import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, setPersistence, browserLocalPersistence, browserSessionPersistence, signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, getDocFromServer, collection, getDocsFromServer, query, where, runTransaction, serverTimestamp } from 'firebase/firestore';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};
export const configured = Object.values(config).every(Boolean);
const app = configured ? initializeApp(config) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
if (app && import.meta.env.VITE_FIREBASE_EMULATOR === 'true') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099');
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
export async function login(email, password, keepSignedIn = false) {
  await setPersistence(auth, keepSignedIn ? browserLocalPersistence : browserSessionPersistence);
  return signInWithEmailAndPassword(auth, email, password);
}
export const observeLogin = callback => onAuthStateChanged(auth, callback);
export const logout = () => signOut(auth);
export async function profile(uid) {
  const snapshot = await getDocFromServer(doc(db, 'users', uid));
  if (!snapshot.exists() || snapshot.data().active !== true || !['admin', 'child'].includes(snapshot.data().role)) {
    throw new Error('등록된 활성 회원만 이용할 수 있습니다.');
  }
  return { ...snapshot.data(), uid };
}
export async function members() {
  const snapshot = await getDocsFromServer(collection(db, 'users'));
  return snapshot.docs.map(item => ({ ...item.data(), uid: item.id }));
}
export async function familyDirectory() {
  const snapshot = await getDocFromServer(doc(db, 'family', 'active'));
  return snapshot.exists() ? snapshot.data().members : [];
}
function directoryData(list) {
  return {
    members: list,
    uids: list.map(user => user.uid),
    childUids: list.filter(user => user.role === 'child').map(user => user.uid)
  };
}
export async function initializeDirectory(users) {
  const directory = doc(db, 'family', 'active');
  const snapshot = await getDocFromServer(directory);
  if (!snapshot.exists() || !Array.isArray(snapshot.data().childUids)) {
    await runTransaction(db, async transaction => {
      const current = await transaction.get(directory);
      if (current.exists() && Array.isArray(current.data().childUids)) return;
      const list = users.filter(user => user.active).map(({ uid, name, role }) => ({ uid, name, role, active: true }));
      transaction.set(directory, directoryData(list));
    });
  }
}
export async function registerChild(uid, name) {
  const ref = doc(db, 'users', uid);
  const directory = doc(db, 'family', 'active');
  await runTransaction(db, async transaction => {
    const existing = await transaction.get(ref);
    const snapshot = await transaction.get(directory);
    if (existing.exists()) throw new Error('이미 등록된 회원입니다.');
    const list = [...(snapshot.data()?.members || []), { uid, name, role: 'child', active: true }];
    transaction.set(ref, { name, role: 'child', active: true, parentUid: auth.currentUser.uid, createdAt: serverTimestamp() });
    transaction.set(directory, directoryData(list));
  });
}
export async function setMemberActive(uid, active) {
  const ref = doc(db, 'users', uid);
  const directory = doc(db, 'family', 'active');
  await runTransaction(db, async transaction => {
    const user = (await transaction.get(ref)).data();
    const snapshot = await transaction.get(directory);
    const list = (snapshot.data()?.members || []).filter(member => member.uid !== uid);
    if (active) list.push({ uid, name: user.name, role: user.role, active: true });
    transaction.update(ref, { active });
    transaction.set(directory, directoryData(list));
  });
}
export async function fetchDocuments(path, constraints = []) {
  const snapshot = await getDocsFromServer(query(collection(db, path), ...constraints));
  return snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
}
export { where };
