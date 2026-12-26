import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  setPersistence,
  browserLocalPersistence,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD0lQ8r2kNNKdSd4LaAgQMzqU5RmOTdHSg",
  authDomain: "artwarchive.firebaseapp.com",
  projectId: "artwarchive",
  storageBucket: "artwarchive.firebasestorage.app",
  messagingSenderId: "644983781227",
  appId: "1:644983781227:web:9f9774404dce738cc7be2e"
};

// 지인들이 로그인창에서 입력하는 공용 비밀번호 계정. Firebase Authentication에
// 이 이메일로 사용자를 만들어두세요. 읽기 전용 — Firestore 규칙에서 쓰기는
// 아래 관리자 계정에게만 허용합니다.
// 주소가 공개 저장소에서 그대로 검색되지 않게 base64로 적는다(숨김일 뿐 비밀은 아니다).
export const SHARED_LOGIN_EMAIL = atob("bXkuYWUwbmlhbmRyZWFtc0BnbWFpbC5jb20=");

// 관리자 모드는 구글 계정으로 켠다. 관리자 이메일은 공개 저장소에 적지 않고 Firestore의
// admins/{이메일} 문서로 관리한다(권한 규칙은 저장소의 firestore.rules).
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// 관리자 계정 전용 보조 앱 인스턴스. 공용 계정(auth/db)과 완전히 분리돼 있어서,
// 관리자 모드로 전환하기 전에는 이 세션이 로그인되어 있지 않고, Firestore
// 규칙이 관리자 이메일에게만 쓰기를 허용하는 한 개발자 도구로 저장 함수를
// 직접 호출해도 거부됩니다.
const adminApp = initializeApp(firebaseConfig, "admin");
export const adminAuth = getAuth(adminApp);
export const adminDb = getFirestore(adminApp);

export async function signInShared(password) {
  await setPersistence(auth, browserLocalPersistence);
  await signInWithEmailAndPassword(auth, SHARED_LOGIN_EMAIL, password);
}

// 관리자 모드는 구글 로그인으로 켠다. 관리자 계정이 아닌 구글 계정은 바로 로그아웃시키고 false를 돌려준다.
// (팝업 차단을 피하려면 버튼을 누른 그 자리에서 바로 불러야 해서, 앞에 await를 두지 않는다.)
export async function signInAdmin() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const { user } = await signInWithPopup(adminAuth, provider);
  if (await isAdminUser(user)) return true;
  await signOut(adminAuth);
  return false;
}

// 구글로 로그인한 계정이 admins 목록에 있는지 확인한다. 관리자가 아니면 규칙이 읽기 자체를 거부한다.
export async function isAdminUser(user) {
  if (!user?.providerData.some((p) => p.providerId === "google.com")) return false;
  try {
    return (await getDoc(doc(adminDb, "admins", user.email))).exists();
  } catch (e) {
    if (e.code === "permission-denied") return false;
    throw e;
  }
}

export async function logoutAdmin() {
  await signOut(adminAuth);
}

export async function logoutAll() {
  await signOut(auth);
  try {
    await signOut(adminAuth);
  } catch (e) {
    console.error("관리자 세션 로그아웃 실패:", e);
  }
}
