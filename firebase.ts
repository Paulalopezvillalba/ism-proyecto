import { initializeApp, getApp, getApps } from "firebase/app";

import {
  initializeAuth,
  getAuth,
  type Auth,
} from "firebase/auth";

// @ts-expect-error Exportación React Native no reconocida por los tipos de Firebase 13.2.0
import { getReactNativePersistence } from "firebase/auth";

import { getFirestore } from "firebase/firestore";

import AsyncStorage from "@react-native-async-storage/async-storage";

// Configuración de Firebase de Trady
const firebaseConfig = {
  apiKey: "AIzaSyAJI3cLRXtDCa3hukKdpgiuJ7Vd5VTpwPw",
  authDomain: "trady-61c17.firebaseapp.com",
  projectId: "trady-61c17",
  storageBucket: "trady-61c17.firebasestorage.app",
  messagingSenderId: "1091213911429",
  appId: "1:1091213911429:web:984b65cd5602754d6f50ec",
  measurementId: "G-BX7H2999VR"
};

// Inicializar Firebase
const app = getApps().length > 0
  ? getApp()
  : initializeApp(firebaseConfig);

// Inicializar Firebase Authentication
let auth: Auth;

try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch (error) {
  // Si Authentication ya estaba inicializado, reutilizarlo
  auth = getAuth(app);
}

// Inicializar Firestore
const db = getFirestore(app);

// Exportar los servicios para utilizarlos en toda la aplicación
export { app, auth, db };
