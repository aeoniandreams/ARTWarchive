"""저장소에 올리지 않는 그림을 Firestore `assets` 컬렉션에 올린다. 그림을 바꾸거나 새로 넣은 뒤에 실행한다.

사용법: python tools/upload_assets.py <서비스 계정 키.json>
"""
import hashlib
import mimetypes
import sys
from pathlib import Path

from google.cloud import firestore
from google.oauth2 import service_account

ROOT = Path(__file__).resolve().parent.parent
PATTERNS = ["images/characters/*", "images/emoticons/*", "images/list-bg/*", "images/home-bg.webp", "icons/*"]
MAX_BYTES = 1_000_000  # Firestore 문서 하나의 한도(1MiB)보다 작아야 한다.

mimetypes.add_type("image/webp", ".webp")

creds = service_account.Credentials.from_service_account_file(sys.argv[1])
db = firestore.Client(project=creds.project_id, credentials=creds)

files = {}
for pattern in PATTERNS:
    for file in sorted(ROOT.glob(pattern)):
        path = file.relative_to(ROOT).as_posix()
        data = file.read_bytes()
        assert len(data) <= MAX_BYTES, f"{path}: {len(data)} bytes"
        files[path] = hashlib.sha1(data).hexdigest()[:12]
        db.collection("assets").document(path.replace("/", "__")).set(
            {"path": path, "mime": mimetypes.guess_type(path)[0], "data": data}
        )

# 목록(manifest)은 merge로 써서, 이 컴퓨터에 없는 파일이 목록에서 빠지지 않게 한다.
db.collection("assets").document("_manifest").set({"files": files}, merge=True)

# 올린 내용이 원본과 같은지 다시 읽어 확인한다.
for path, digest in files.items():
    saved = db.collection("assets").document(path.replace("/", "__")).get().to_dict()
    assert hashlib.sha1(saved["data"]).hexdigest()[:12] == digest, path
print(f"uploaded and verified {len(files)} files")
