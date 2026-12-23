// Only an explicit Save writes file data. One structured-cloned snapshot keeps
// shared texture maps shared across outfits. The viewer has its own database.
export async function snapshot(operation, value) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('nte-mint-studio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('files', operation === 'get' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('files');
      const request = operation === 'put' ? store.put(value, 'mint') : store[operation]('mint');
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || Error('Local storage unavailable.'));
    });
  } finally {
    db.close();
  }
}
