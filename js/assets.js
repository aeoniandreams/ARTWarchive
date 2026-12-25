// 저작권이 있는 그림(프로필 사진·이모티콘·아이콘·배경)은 공개 저장소에 두지 않고 Firestore `assets` 컬렉션에 둔다.
// 로그인한 뒤에 받아서 임시 주소(blob:)로 바꿔 쓴다. 코드·저장된 글에는 원래 경로("images/…")를 그대로 적고,
// 화면에 그릴 때만 바꾸며 저장할 때는 restoreAssetPaths로 되돌린다.
// 로그인 전 화면이 쓰는 로고·로딩 이미지는 저장소에 남아 있어서 여기서 다루지 않는다.

const CACHE_NAME = "artw-assets";
const pathToUrl = new Map();
const urlToPath = new Map();

// Firestore 문서 ID에는 "/"를 쓸 수 없다.
export const assetDocId = (path) => path.replaceAll("/", "__");
// "images/list-bg/talk.jpg" → CSS 변수 "--asset-images-list-bg-talk-jpg"
const cssVarName = (path) => "--asset-" + path.replace(/[^a-z0-9]+/gi, "-");

function swapImg(img) {
  const path = img.getAttribute("src");
  const url = pathToUrl.get(path);
  if (!url) return;
  img.setAttribute("data-asset", path);
  img.setAttribute("src", url);
}

function swapWithin(node) {
  if (node.tagName === "IMG") swapImg(node);
  else node.querySelectorAll?.("img").forEach(swapImg);
}

new MutationObserver((mutations) => {
  if (!pathToUrl.size) return;
  mutations.forEach((m) => {
    if (m.type === "attributes") swapWithin(m.target);
    else m.addedNodes.forEach(swapWithin);
  });
}).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });

async function openCache() {
  try {
    return await caches.open(CACHE_NAME);
  } catch {
    return null; // 사생활 보호 모드 등에서는 캐시 없이 매번 받는다.
  }
}

// getManifest() → { 경로: 해시 }, getFile(경로) → { mime, bytes }
export async function loadProtectedAssets({ getManifest, getFile }) {
  const files = await getManifest();
  const cache = await openCache();
  const keep = new Set();
  await Promise.all(
    Object.entries(files).map(async ([path, hash]) => {
      // 그림이 바뀌면 해시가 달라져 새로 받는다.
      const key = new URL(`__asset/${hash}/${path}`, location.href).href;
      keep.add(key);
      if (pathToUrl.has(path)) return;
      try {
        let blob = await cache?.match(key).then((res) => res?.blob());
        if (!blob) {
          const { mime, bytes } = await getFile(path);
          blob = new Blob([bytes], { type: mime });
          cache?.put(key, new Response(blob, { headers: { "Content-Type": mime } })).catch(() => {});
        }
        const url = URL.createObjectURL(blob);
        pathToUrl.set(path, url);
        urlToPath.set(url, path);
        document.documentElement.style.setProperty(cssVarName(path), `url("${url}")`);
      } catch (e) {
        console.error("그림 불러오기 실패:", path, e);
      }
    })
  );
  cache?.keys().then((keys) => keys.forEach((req) => keep.has(req.url) || cache.delete(req))).catch(() => {});
  swapWithin(document.body);
}

export function clearAssetCache() {
  globalThis.caches?.delete(CACHE_NAME).catch(() => {});
}

// 저장하기 직전의 HTML에서 임시 주소를 원래 경로로 되돌린다.
export function restoreAssetPaths(html) {
  let out = html;
  if (out.includes("data-asset")) {
    // 다른 창에서 복사해 온 그림은 임시 주소를 몰라도 data-asset에 적힌 경로로 되돌린다.
    const template = document.createElement("template");
    template.innerHTML = out;
    template.content.querySelectorAll("img[data-asset]").forEach((img) => {
      img.setAttribute("src", img.getAttribute("data-asset"));
      img.removeAttribute("data-asset");
    });
    out = template.innerHTML;
  }
  urlToPath.forEach((path, url) => {
    out = out.replaceAll(url, path);
  });
  return out;
}
