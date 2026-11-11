
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
} from "firebase/auth";

import { auth } from "../..firebase.ts";
import { validarCorreoUCO } from "../utils/validarCorreo.js";

export async function registrarUsuario(
  email: string,
  password: string
) {
  // 1. Validar el dominio universitario
  const correo = email.trim().toLowerCase();

  if (!validarCorreoUCO(correo)) {
    throw new Error(
      "Solo se permiten correos de la Universidad de Córdoba (@uco.es)."
    );
  }

  // 2. Crear la cuenta en Firebase
  const credencial = await createUserWithEmailAndPassword(
    auth,
    correo,
    password
  );

  // 3. Enviar el correo de verificación
  await sendEmailVerification(credencial.user);

  return credencial.user;
}
