
export function verifyUCOMail(email: string): boolean {
  const mail = email.trim().toLowerCase();

  // Comprobar que es un correo válido y termina exactamente en @uco.es
  const patron = /^[^\s@]+@uco\.es$/;

  return patron.test(mail);
}
