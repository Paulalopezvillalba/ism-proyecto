
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
} from "firebase/auth";

import { auth } from "../../firebase";
import { verifyUCOMail } from "../utils/verifyUCOMail.js";

export async function registerUser(
  email: string,
  password: string
) {
  // 1. Validar el dominio universitario
  const mail = email.trim().toLowerCase();

  if (!verifyUCOMail(mail)) {
    throw new Error(
      "Solo se permiten correos de la Universidad de Córdoba (@uco.es)."
    );
  }

  // 2. Crear la cuenta en Firebase
  const credencial = await createUserWithEmailAndPassword(
    auth,
    mail,
    password
  );

  // 3. Enviar el correo de verificación
  await sendEmailVerification(credencial.user);

  return credencial.user;
}
