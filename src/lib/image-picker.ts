import { requireOptionalNativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';

export type ImagePicker = typeof import('expo-image-picker');

/** expo-image-picker is native; dev builds made before it was added don't have it. */
export function imagePicker(): ImagePicker | null {
  if (!requireOptionalNativeModule('ExponentImagePicker')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- must stay lazy (see above)
  return require('expo-image-picker') as ImagePicker;
}

/** Take or choose a photo. Returns a temporary uri, or null if cancelled / not allowed. */
export async function pickPhoto(fromCamera: boolean, square = false): Promise<string | null | 'denied' | 'unavailable'> {
  const ip = imagePicker();
  if (!ip) return 'unavailable';
  const perm = fromCamera ? await ip.requestCameraPermissionsAsync() : await ip.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return 'denied';
  const opts = { mediaTypes: ['images' as const], quality: 0.7, allowsEditing: square, aspect: square ? ([1, 1] as [number, number]) : undefined };
  const r = fromCamera ? await ip.launchCameraAsync(opts) : await ip.launchImageLibraryAsync(opts);
  return !r.canceled && r.assets[0] ? r.assets[0].uri : null;
}

/** Copy a picked file into the app's documents folder under `dir`, returning the new uri. */
export async function keepFile(uri: string, dir: string, name: string) {
  const d = new Directory(Paths.document, dir);
  if (!d.exists) d.create({ intermediates: true });
  const ext = uri.split('.').pop()?.split('?')[0] || 'jpg';
  const dest = new File(d, `${name}.${ext}`);
  await new File(uri).copy(dest); // async in SDK 58
  if (!dest.exists) throw new Error('Could not save the photo. Try again.');
  return dest.uri;
}
