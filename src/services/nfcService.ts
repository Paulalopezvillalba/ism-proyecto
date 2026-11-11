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
    try {
      await NfcManager.requestTechnology(NfcTech.Ndef);
      const tag = await NfcManager.getTag();
      return tag?.id || null;
    } catch (error) {
      console.warn('Error leyendo la etiqueta NFC:', error);
      return null;
    } finally {
      NfcManager.cancelTechnologyRequest();
    }
  }
};