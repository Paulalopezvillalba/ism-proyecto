import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

export type PhotoSource = "camera" | "library";

const MAX_WIDTH = 600;
const JPEG_QUALITY = 0.35;
export const MAX_RETURN_PHOTOS = 3;
export const MAX_RETURN_PHOTO_DATA_URI_LENGTH = 120_000;

/** Captures one photo or selects up to the remaining return photo count. */
export async function pickItemPhotos(source: PhotoSource, maxPhotos = MAX_RETURN_PHOTOS): Promise<string[]> {
  const selectionLimit = Math.max(1, Math.min(MAX_RETURN_PHOTOS, maxPhotos));
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 0.7,
    ...(source === "camera"
      ? { allowsEditing: true }
      : { allowsMultipleSelection: true, selectionLimit }),
  };

  let result: ImagePicker.ImagePickerResult;
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error("CAMERA_PERMISSION_DENIED");
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  if (result.canceled || !result.assets?.length) return [];

  return Promise.all(result.assets.slice(0, selectionLimit).map(async (asset) => {
    const context = ImageManipulator.manipulate(asset.uri);
    context.resize({ width: MAX_WIDTH });
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });
    if (!saved.base64) throw new Error("No se pudo procesar una de las fotos.");
    let dataUri = `data:image/jpeg;base64,${saved.base64}`;

    if (dataUri.length > MAX_RETURN_PHOTO_DATA_URI_LENGTH) {
      const smallerContext = ImageManipulator.manipulate(asset.uri);
      smallerContext.resize({ width: 400 });
      const smaller = await smallerContext.renderAsync();
      const compact = await smaller.saveAsync({ format: SaveFormat.JPEG, compress: 0.2, base64: true });
      if (!compact.base64) throw new Error("No se pudo comprimir una de las fotos.");
      dataUri = `data:image/jpeg;base64,${compact.base64}`;
    }

    if (dataUri.length > MAX_RETURN_PHOTO_DATA_URI_LENGTH) {
      throw new Error("Una foto supera el tamaño máximo. Prueba con otra imagen de menor resolución.");
    }
    return dataUri;
  }));
}

export async function pickItemPhoto(source: PhotoSource): Promise<string | null> {
  return (await pickItemPhotos(source, 1))[0] ?? null;
}
