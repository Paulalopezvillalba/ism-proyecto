
import { initializeApp, getApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAJI3cLRXtDCa3hukKdpgiuJ7Vd5VTpwPw",
  authDomain: "trady-61c17.firebaseapp.com",
  projectId: "trady-61c17",
  storageBucket: "trady-61c17.firebasestorage.app",
  messagingSenderId: "1091213911429",
  appId: "1:1091213911429:web:984b65cd5602754d6f50ec",
};

const app = getApps().length > 0
  ? getApp()
  : initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);

export default app;
