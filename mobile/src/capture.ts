import * as Picker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';

function clearTemporary(uri: string) {
  if (
    !uri.startsWith(Paths.cache.uri + '/') &&
    !uri.startsWith(Paths.cache.uri.replace(/\/$/, '') + '/')
  )
    return;
  try {
    new File(uri).delete();
  } catch {
    /* The OS may already have reclaimed its cache. */
  }
}

export async function capture(camera: boolean) {
  if (camera && !(await Picker.requestCameraPermissionsAsync()).granted)
    throw Error();
  const options: Picker.ImagePickerOptions = {
    mediaTypes: ['images'],
    exif: false,
    quality: 1,
  };
  const picked = camera
    ? await Picker.launchCameraAsync({
        ...options,
        cameraType: Picker.CameraType.front,
      })
    : await Picker.launchImageLibraryAsync(options);
  if (picked.canceled) return;
  const { uri, width, height } = picked.assets[0];
  try {
    if (Math.min(width, height) < 96 || width * height > 50000000)
      throw Error();
    const ctx = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > 1024)
      ctx.resize(width > height ? { width: 1024 } : { height: 1024 });
    const image = await ctx.renderAsync();
    if (Math.min(image.width, image.height) < 96) throw Error();
    const result = await image.saveAsync({
      base64: true,
      compress: 0.8,
      format: SaveFormat.JPEG,
    });
    try {
      if (!result.base64 || result.base64.length > 4194304) throw Error();
      return 'data:image/jpeg;base64,' + result.base64;
    } finally {
      clearTemporary(result.uri);
    }
  } finally {
    clearTemporary(uri);
  }
}
