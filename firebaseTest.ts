
import { collection, getDocs } from "firebase/firestore";
import { db } from "./firebase";

export async function probarFirebase() {
  console.log("Conectando con Firebase...");

  try {
    const resultado = await getDocs(
      collection(db, "users")
    );

    console.log("CONEXIÓN CORRECTA CON FIREBASE");
    console.log("Proyecto: trady-61c17");
    console.log("Colección: users");
    console.log("Documentos encontrados:", resultado.size);

    return true;

  } catch (error) {
    console.error("ERROR DE CONEXIÓN CON FIREBASE:", error);

    return false;
  }
}
