import { type Day, toDay } from './dates';

/** The same as files.ts, for trying the app in a browser. */
function pickSome(multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = multiple;
    input.addEventListener('change', () => resolve([...(input.files ?? [])]));
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}
const pick = async (): Promise<File | null> => (await pickSome(false))[0] ?? null;

export async function pickPictures(): Promise<{ uri: string; day: Day | null }[]> {
  const files = await pickSome(true);
  return files.map((file) => ({ uri: URL.createObjectURL(file), day: toDay(new Date(file.lastModified)) }));
}
export const dropFile = (uri: string) => URL.revokeObjectURL(uri);
export async function saveFiles(type: string, files: { name: string; read: () => Uint8Array }[]): Promise<boolean> {
  for (const { name, read } of files) await saveFile(name, type, read());
  return true;
}

export const pickText = async (): Promise<string | null> => (await pick())?.text() ?? null;

export async function pickBytes(): Promise<Uint8Array | null> {
  const file = await pick();
  return file && new Uint8Array(await file.arrayBuffer());
}

export async function saveFile(name: string, type: string, data: Uint8Array): Promise<boolean> {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
  return true;
}

/** A browser only saves files where it always does. */
export const pickFolder = async (): Promise<string | null> => null;
export function saveAndTidy() {}

/** The browser has one place for databases, and leaves no copies behind. */
export const listFolder: string | undefined = undefined;
export const photoFolder: string | undefined = undefined;
export function removeLeftovers() {}
export const shareText = (message: string): Promise<unknown> => navigator.clipboard.writeText(message);
