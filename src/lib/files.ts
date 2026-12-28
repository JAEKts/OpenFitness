import { Directory, File } from 'expo-file-system';
import { Platform } from 'react-native';

/** Android would start at the top of the storage, which apps can't save in. Documents is fine. */
const startIn =
  Platform.OS === 'android' ? 'content://com.android.externalstorage.documents/document/primary%3ADocuments' : undefined;

/** Lets you pick a file, and gives back what's in it. Null if you change your mind. */
export async function pickText(): Promise<string | null> {
  // Phones disagree on what type a .csv file is, so every file can be picked.
  const { canceled, result } = await File.pickFileAsync({ mimeTypes: ['*/*'] });
  return canceled ? null : result.text();
}

export async function pickBytes(): Promise<Uint8Array | null> {
  const { canceled, result } = await File.pickFileAsync({ mimeTypes: ['*/*'] });
  return canceled ? null : result.bytes();
}

/** Saves a file in a folder you pick. False if you change your mind. */
export async function saveFile(name: string, type: string, data: Uint8Array): Promise<boolean> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync(startIn);
  } catch (error) {
    if (/cancel/i.test(String(error))) return false;
    throw error;
  }
  folder.createFile(name, type).write(data);
  return true;
}
