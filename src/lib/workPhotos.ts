// Work photos in the web app: a picture of the site or the finished work as the worker's own proof for one employer
// and day. Kept only in this browser (IndexedDB): never uploaded, never in backups, removed with the diary.
import { workPhotoName } from '@core/photos';

const DB = 'mehnatmoney-photos';
const STORE = 'photos';
/** Photos are shrunk so a phone's storage is not filled: the long side at most this many pixels. */
const MAX_SIDE = 1280;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** The names of every saved photo, to show which work days have one. */
export async function photoNames(): Promise<Set<string>> {
  if (typeof indexedDB === 'undefined') return new Set();
  return new Set((await run('readonly', (store) => store.getAllKeys())).map(String));
}

export async function photoFor(employerId: string, day: string): Promise<Blob | null> {
  const name = workPhotoName(employerId, day);
  if (!name) return null;
  return (await run<Blob | undefined>('readonly', (store) => store.get(name))) ?? null;
}

/** A smaller JPEG copy of the picture, without its location or other camera details (the canvas drops them). */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('photo')), 'image/jpeg', 0.7));
}

export async function addPhoto(employerId: string, day: string, file: File) {
  const name = workPhotoName(employerId, day);
  if (!name || !file.type.startsWith('image/')) throw new Error('photo');
  const blob = await shrink(file);
  await run('readwrite', (store) => store.put(blob, name));
}

export async function removePhoto(employerId: string, day: string) {
  const name = workPhotoName(employerId, day);
  if (name) await run('readwrite', (store) => store.delete(name));
}

/** Every work photo, removed when the diary is cleared or the account deleted. */
export async function clearPhotos() {
  if (typeof indexedDB === 'undefined') return;
  await run('readwrite', (store) => store.clear()).catch(() => undefined);
}
