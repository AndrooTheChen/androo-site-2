// Only an explicit Save writes file data. One snapshot per character keeps
// shared texture maps shared across outfits. The viewer has its own database.
export async function snapshot(operation, key, value) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('nte-mint-studio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('files', operation.startsWith('get') ? 'readonly' : 'readwrite');
      const store = tx.objectStore('files');
      // The existing 'mint' key and record shape remain valid without migration.
      const request = operation === 'getAllKeys'
        ? store.getAllKeys()
        : operation === 'put' ? store.put(value, key) : store[operation](key);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || Error('Local storage unavailable.'));
    });
  } finally {
    db.close();
  }
}
