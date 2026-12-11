// Saves a CSV file: a download in the browser, the share sheet on phones.
// The CSV text itself is built in csv.js (kept free of react-native for tests).
import { Platform, Share } from 'react-native';

export { csvFilename, participantsCsv } from './csv';

export async function shareCsv(filename, text) {
  if (Platform.OS !== 'web') {
    await Share.share({ message: text, title: filename });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking at once can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
