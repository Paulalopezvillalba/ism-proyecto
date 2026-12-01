import {
  collection, doc, getDoc, getDocs, orderBy, query, updateDoc,
} from "firebase/firestore";
import { db } from "../../firebase";
import type { User } from "../types/user";

const usersRef = collection(db, "users");
const BLOCK_THRESHOLD = 3;

function toUser(d: { id: string; data: () => any }): User {
  return { ...(d.data() as Omit<User, "id">), id: d.id };
}

/** Trae todos los usuarios ordenados por apellido. Solo lo usa el admin. */
export async function getAllUsers(): Promise<User[]> {
  const snap = await getDocs(query(usersRef, orderBy("lastname", "asc")));
  return snap.docs.map(toUser);
}

export async function getUserById(id: string): Promise<User | null> {
  const snap = await getDoc(doc(db, "users", id));
  return snap.exists() ? toUser(snap) : null;
}

export const PUNISHMENT_BLOCK_THRESHOLD = 3;

/**
 * Actualiza las penalizaciones del usuario y calcula el bloqueo automáticamente:
 * blocked = punishment >= 3
 *
 * Acepta cualquier entero entre 0 y 99; fuera de ese rango se acota.
 * Las reglas de Firestore exigen que `blocked` vaya siempre sincronizado
 * con `punishment`, por eso se escriben los dos campos en la misma operación.
 */
export async function updateUserPunishment(
  userId: string,
  punishment: number
): Promise<void> {
  const value = Math.max(0, Math.min(99, Math.trunc(punishment)));

  await updateDoc(doc(db, "users", userId), {
    punishment: value,
    blocked: value >= PUNISHMENT_BLOCK_THRESHOLD,
  });
}