/** Gravações guardadas no IndexedDB deste navegador. Nada sai do aparelho. */
import { Take, TakeMeta } from './take';

const DB_NAME = 'basslab-studio-takes';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      // O resumo fica separado para listar sem carregar os megabytes de áudio
      req.result.createObjectStore('meta', { keyPath: 'id' });
      req.result.createObjectStore('takes', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(['meta', 'takes'], mode);
      const req = work(tx);
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function saveTake(take: Take): Promise<void> {
  const { id, songTitle, createdAt, bpm, durationSec, hits, judged, calibrated } = take;
  const meta: TakeMeta = { id, songTitle, createdAt, bpm, durationSec, hits, judged, calibrated };
  await run('readwrite', (tx) => {
    tx.objectStore('meta').put(meta);
    tx.objectStore('takes').put(take);
  });
  // Pede ao navegador para não apagar sob falta de espaço; se ele recusar, segue valendo
  void navigator.storage?.persist?.();
}

export async function listTakes(): Promise<TakeMeta[]> {
  const all = await run<TakeMeta[]>('readonly', (tx) => tx.objectStore('meta').getAll());
  return (all ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function loadTake(id: string): Promise<Take | undefined> {
  return run<Take | undefined>('readonly', (tx) => tx.objectStore('takes').get(id));
}

export async function deleteTake(id: string): Promise<void> {
  await run('readwrite', (tx) => {
    tx.objectStore('meta').delete(id);
    tx.objectStore('takes').delete(id);
  });
}
