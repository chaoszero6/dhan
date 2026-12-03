import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { BACKUP_FILE } from './providers';

/** Saves/shares the encrypted backup. Dated name so several backups don't overwrite each other. */
export async function shareBackupFile(content: string, name: string = BACKUP_FILE) {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  f.write(content);
  await Sharing.shareAsync(f.uri, { mimeType: 'application/octet-stream', dialogTitle: 'Save Dhan backup' });
}

export async function readPickedText(): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
  if (r.canceled || !r.assets[0]) return null;
  return new File(r.assets[0].uri).text();
}
