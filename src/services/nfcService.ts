import NfcManager, { NfcTech } from 'react-native-nfc-manager';

export const nfcService = {
  // Inicializar la antena NFC
  async init(): Promise<void> {
    try {
      await NfcManager.start();
    } catch (error) {
      console.warn('Error al inicializar el módulo NFC:', error);
    }
  },

  // Verificar si el teléfono soporta NFC
  async isSupported(): Promise<boolean> {
    return await NfcManager.isSupported();
  },

  // Escanear una etiqueta NFC y obtener su UID

  async scanTagUID(): Promise<string | null> {
    let requested = false;

    try {
      await NfcManager.requestTechnology(NfcTech.NfcA);
      requested = true;

      const tag = await NfcManager.getTag();
      return tag?.id || null;
    } catch (error) {
      console.warn('Error leyendo la etiqueta NFC:', error);
      return null;
    } finally {
      if (requested) {
        try {
          await NfcManager.cancelTechnologyRequest();
        } catch (error) {
          console.warn('Error al cerrar la lectura NFC:', error);
        }
      }
    }
  }

};