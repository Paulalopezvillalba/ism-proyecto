
export function validarCorreoUCO(email: string): boolean {
  const correo = email.trim().toLowerCase();

  // Comprobar que es un correo válido y termina exactamente en @uco.es
  const patron = /^[^\s@]+@uco\.es$/;

  return patron.test(correo);
}
