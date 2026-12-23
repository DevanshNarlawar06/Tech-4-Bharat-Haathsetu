/* Her filmed clips, kept on the phone until the reel is sent, so a phone call,
   a reload or the back button never costs her the filming. Everything here is
   a bonus: when the phone has no room, filming goes on without it. */

const DB = "hs.reel-clips";
const STORE = "clips";
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

type Row = { reel: string; shot: string; file: File; at: number };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: ["reel", "shot"] });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<R>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<R> | void): Promise<R | undefined> {
  const db = await open();
  try {
    return await new Promise<R | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function keepClip(reel: string, shot: string, file: File) {
  await run("readwrite", (s) => void s.put({ reel, shot, file, at: Date.now() } satisfies Row)).catch(() => {});
}

/** Forget one shot's clip, or with no shot, all of the reel's. */
export async function forgetClips(reel: string, shot?: string) {
  const which = shot ? IDBKeyRange.only([reel, shot]) : IDBKeyRange.bound([reel], [reel, []]);
  await run("readwrite", (s) => void s.delete(which)).catch(() => {});
}

/** The reel's clips by shot. Clips nobody came back for in a week are cleared. */
export async function keptClips(reel: string): Promise<Record<string, File>> {
  try {
    const rows = ((await run("readonly", (s) => s.getAll())) ?? []) as Row[];
    const old = rows.filter((r) => Date.now() - r.at > KEEP_MS);
    if (old.length) await run("readwrite", (s) => old.forEach((r) => s.delete([r.reel, r.shot])));
    return Object.fromEntries(rows.filter((r) => r.reel === reel && !old.includes(r)).map((r) => [r.shot, r.file]));
  } catch {
    return {};
  }
}
