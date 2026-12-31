import { Directory, File, Paths } from 'expo-file-system';
import { Platform, Share } from 'react-native';

import { type Day, toDay } from '@/lib/dates';
import { stepOut } from '@/state/lock';

/** Android would start at the top of the storage, which apps can't save in. Documents is fine. */
const startIn =
  Platform.OS === 'android'
    ? 'content://com.android.externalstorage.documents/document/primary%3ADocuments'
    : undefined;

/**
 * Where the built-in lists are unpacked. Android has a folder that it leaves out when it backs up the
 * phone. Anywhere else they'd take more room than it allows an app, and then it backs up nothing.
 */
export const listFolder: string | undefined =
  Platform.OS === 'android'
    ? `${Paths.document.uri.replace(/\/*$/, '')}/../no_backup/lists`
    : new Directory(Paths.cache, 'lists').uri;

/** Where the photos are: a place that Android leaves out of its backup as well, or there'd be no room for the rest. */
export const photoFolder: string | undefined =
  Platform.OS === 'android' ? `${Paths.document.uri.replace(/\/*$/, '')}/../no_backup/photos` : undefined;

/**
 * Unpacking a list leaves a second copy behind, and so does saving a file on an iPhone. The camera makes a file
 * for each photo, which stays when the app is closed at the wrong moment. Up to 0.2.7, the food list was kept
 * somewhere else.
 */
export function removeLeftovers() {
  try {
    const copies = Paths.cache
      .list()
      .filter(({ name }) => /^(ExponentAsset-.*\.db|openfitness-.*|photo-.*\.jpg)$/.test(name));
    for (const copy of [...copies, new File(Paths.document, 'SQLite', 'reference.db')]) {
      if (copy.exists) copy.delete();
    }
  } catch {
    // It only wastes some room, which is no reason to stop.
  }
}

/** Lets you pick a file, and gives back what's in it. Null if you change your mind. */
export async function pickText(): Promise<string | null> {
  // Phones disagree on what type a .csv file is, so every file can be picked.
  const { canceled, result } = await stepOut(() => File.pickFileAsync({ mimeTypes: ['*/*'] }));
  return canceled ? null : result.text();
}

export async function pickBytes(): Promise<Uint8Array | null> {
  const { canceled, result } = await stepOut(() => File.pickFileAsync({ mimeTypes: ['*/*'] }));
  if (canceled) return null;
  // An iPhone hands over the file while its picker is still sliding away, and a sheet that opens
  // during that never shows up.
  if (Platform.OS === 'ios') await new Promise((resolve) => setTimeout(resolve, 700));
  return result.bytes();
}

/** Lets you pick pictures. `day` is when each was last changed, which is mostly the day it was taken. */
export async function pickPictures(): Promise<{ uri: string; day: Day | null }[]> {
  const { canceled, result } = await stepOut(() => File.pickFileAsync({ mimeTypes: ['image/*'], multipleFiles: true }));
  if (canceled) return [];
  return result.map(({ uri, lastModified }) => ({ uri, day: lastModified ? toDay(new Date(lastModified)) : null }));
}

/** Deletes a file that was only there in between. */
export function dropFile(uri: string) {
  const file = new File(uri);
  if (file.exists) file.delete();
}

/** Saves a few files in a folder you pick. False if you change your mind. */
export async function saveFiles(type: string, files: { name: string; read: () => Uint8Array }[]): Promise<boolean> {
  const folder = await pickFolder();
  if (folder === null) return false;
  for (const { name, read } of files) new Directory(folder).createFile(name, type).write(read());
  return true;
}

/** Saves a file where you pick. False if you change your mind. */
export async function saveFile(name: string, type: string, data: Uint8Array): Promise<boolean> {
  if (Platform.OS === 'ios') {
    // An iPhone saves and sends files from its share sheet, which starts from a file of our own.
    removeLeftovers();
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    file.write(data);
    const onlyCopies = 'com.apple.UIKit.activity.CopyToPasteboard'; // and that's gone with the next thing you copy
    const { action } = await stepOut(() => Share.share({ url: file.uri }, { excludedActivityTypes: [onlyCopies] }));
    return action === Share.sharedAction;
  }
  const folder = await pickFolder();
  if (folder === null) return false;
  new Directory(folder).createFile(name, type).write(data);
  return true;
}

/** Hands some text over to another app. */
export const shareText = (message: string) => stepOut(() => Share.share({ message }));

/** Lets you pick a folder, and gives back the phone's address for it. The app can use it from then on. */
export async function pickFolder(): Promise<string | null> {
  try {
    return (await stepOut(() => Directory.pickDirectoryAsync(startIn))).uri;
  } catch (error) {
    if (/cancel/i.test(String(error))) return null;
    throw error;
  }
}

/** Saves a file in a folder that was picked before, and deletes the oldest ones that `isOld` names, beyond `keep`. */
export function saveAndTidy(folder: string, name: string, type: string, data: Uint8Array, isOwn: RegExp, keep: number) {
  const place = new Directory(folder);
  place.createFile(name, type).write(data);
  const own = place
    .list()
    .filter((file): file is File => file instanceof File && isOwn.test(file.name))
    .sort((a, b) => (a.name < b.name ? 1 : -1));
  for (const file of own.slice(keep)) file.delete();
}
