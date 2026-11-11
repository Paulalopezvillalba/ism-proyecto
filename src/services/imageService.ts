import * as ImagePicker from 'expo-image-picker';

export const imageService = {
  // Tomar una fotografía del objeto para la devolución
  async takePhoto(): Promise<string | null> {
    const permission = await ImagePicker.requestCameraPermissionsAsync();

    if (!permission.granted) {
      alert('Es necesario conceder permisos de cámara para continuar.');
      return null;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.7, // Comprimimos la imagen para no saturar la base de datos ni el envío
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      return result.assets[0].uri;
    }

    return null;
  }
};