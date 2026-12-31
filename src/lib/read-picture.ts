import type { Picture } from '@/db/photos';
import { shrink } from '../../modules/photo-camera';

/** A picture in both sizes, ready to save. Large enough for a phone's whole screen, and small enough to keep many. */
export async function readPicture(uri: string): Promise<Picture> {
  if (shrink === null) throw new Error('Photos need Android 9 or newer.');
  return { image: await shrink(uri, 1440), small: await shrink(uri, 400) };
}
