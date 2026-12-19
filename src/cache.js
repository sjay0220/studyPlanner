const database = new Promise((resolve, reject) => {
  const request = indexedDB.open('study-planner', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('accounts');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function access(mode, operation) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('accounts', mode);
    const request = operation(transaction.objectStore('accounts'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}
export const loadCache = uid => access('readonly', store => store.get(uid));
export const saveCache = (uid, data) => access('readwrite', store => store.put(data, uid));
export const clearCache = uid => access('readwrite', store => store.delete(uid));
