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

/**
 * Actualiza las penalizaciones del usuario y calcula el bloqueo automáticamente:
 * blocked = punishment >= 3
 */
export async function updateUserPunishment(
  userId: string,
  punishment: number
): Promise<void> {
  if (!Number.isInteger(punishment) || punishment < 0) {
    throw new Error("Las penalizaciones deben ser un entero no negativo.");
  }
  await updateDoc(doc(db, "users", userId), {
    punishment,
    blocked: punishment >= BLOCK_THRESHOLD,
  });
}

export const PUNISHMENT_BLOCK_THRESHOLD = BLOCK_THRESHOLD;