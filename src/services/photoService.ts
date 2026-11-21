import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

export type PhotoSource = "camera" | "library";

const MAX_WIDTH = 800;
const JPEG_QUALITY = 0.6;

/**
 * Abre la cámara o la galería, reduce la imagen y la devuelve como
 * data URI (texto) lista para guardar en Firestore.
 * Devuelve null si el usuario cancela o no concede permisos.
 */
export async function pickItemPhoto(source: PhotoSource): Promise<string | null> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [4, 3],
    quality: 0.8,
  };

  let result: ImagePicker.ImagePickerResult;

  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error("CAMERA_PERMISSION_DENIED");
    }
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const context = ImageManipulator.manipulate(result.assets[0].uri);
  context.resize({ width: MAX_WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: JPEG_QUALITY,
    base64: true,
  });

  if (!saved.base64) return null;

  // Log temporal para verificar el tamaño real de la foto
  const byteSize = Math.ceil(saved.base64.length * 0.75);
  console.log(
    `📸 Foto procesada: ${Math.round(byteSize / 1024)} KB (límite Firestore: ~1000 KB)`
  );

  return `data:image/jpeg;base64,${saved.base64}`;
}