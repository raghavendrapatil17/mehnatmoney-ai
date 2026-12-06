// Work photos: a picture of the site or the finished work as the worker's own proof for one employer and day.
// Kept only on this phone (app storage, not the gallery): never uploaded, never in backups, removed with the diary.
import * as ImagePicker from 'expo-image-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { workPhotoName } from '@core/photos.ts';

const folder = () => new Directory(Paths.document, 'work-photos');

/** The saved photo for this employer and day, if there is one. */
export function photoFor(employerId: string, day: string): File | null {
  const name = workPhotoName(employerId, day);
  if (!name) return null;
  const file = new File(folder(), name);
  return file.exists ? file : null;
}

/** Takes a photo with the camera (or picks one) and keeps a copy for this employer and day. False when cancelled. */
export async function addPhoto(employerId: string, day: string, camera: boolean): Promise<boolean> {
  const name = workPhotoName(employerId, day);
  if (!name) return false;
  const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : { granted: true };
  if (!permission.granted) throw new Error('camera');
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, exif: false };
  const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const uri = result.assets?.[0]?.uri;
  if (result.canceled || !uri) return false;
  const dir = folder();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const target = new File(dir, name);
  if (target.exists) target.delete();
  new File(uri).copy(target);
  // The camera's own temporary file is not kept.
  if (camera && uri.startsWith(Paths.cache.uri)) {
    try { new File(uri).delete(); } catch { /* already gone */ }
  }
  return true;
}

export function removePhoto(employerId: string, day: string) {
  photoFor(employerId, day)?.delete();
}

/** Every work photo, removed when the diary is cleared or the account deleted. */
export function clearPhotos() {
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch { /* nothing to remove */ }
}
