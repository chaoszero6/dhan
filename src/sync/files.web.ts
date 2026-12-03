import * as DocumentPicker from 'expo-document-picker';

import { BACKUP_FILE } from './providers';

/** Saves/shares the encrypted backup. Dated name so several backups don't overwrite each other. */
export async function shareBackupFile(content: string, name: string = BACKUP_FILE) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export async function readPickedText(): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*' });
  if (r.canceled || !r.assets[0]) return null;
  return r.assets[0].file ? r.assets[0].file.text() : (await fetch(r.assets[0].uri)).text();
}
