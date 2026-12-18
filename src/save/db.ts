/** Sauvegarde locale IndexedDB (autosave unique pour le M1).
 *  Règles iOS (docs/02 §2) : tout écrire au retour au premier plan, ne jamais
 *  dépendre d'une écriture différée. */

const DB_NAME = 'simulation-game';
const STORE = 'saves';
const AUTOSAVE_ID = 'autosave';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('ouverture IndexedDB échouée'));
  });
  return dbPromise;
}

/** Écrit la sauvegarde (best effort : on n'interrompt jamais le jeu pour ça). */
export async function saveAutosave(json: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ id: AUTOSAVE_ID, data: json, at: Date.now() }, AUTOSAVE_ID);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Lit la sauvegarde, ou null (aucune / corrompue / indisponible). */
export async function loadAutosave(): Promise<string | null> {
  try {
    const db = await openDb();
    const value = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(AUTOSAVE_ID);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (typeof value === 'object' && value !== null) {
      const rec = value as { data?: unknown };
      if (typeof rec.data === 'string') return rec.data;
    }
    return null;
  } catch {
    return null;
  }
}

/** Supprime la sauvegarde (réinitialisation). */
export async function clearAutosave(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(AUTOSAVE_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignoré
  }
}
