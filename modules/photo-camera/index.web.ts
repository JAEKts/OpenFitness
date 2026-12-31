/** The same as index.ts, for trying the app in a browser. It has no camera there. */
export const PhotoCamera = null;

export async function shrink(uri: string, longest: number): Promise<Uint8Array> {
  const picture = await createImageBitmap(await (await fetch(uri)).blob());
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const canvas = new OffscreenCanvas(Math.round(picture.width * scale), Math.round(picture.height * scale));
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const small = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  return new Uint8Array(await small.arrayBuffer());
}
