// Work photos stay on the worker's phone; this only names the file.
/**
 * The file name for a work photo of one employer and day (the photo itself stays on the phone). Only safe characters,
 * so an id can never point outside the photo folder; null when the id or day is not valid.
 */
export function workPhotoName(employerId: string, day: string): string | null {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(employerId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return `${employerId}_${day}.jpg`;
}
