import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs,
  query, updateDoc, where, limit,
} from "firebase/firestore";
import { db } from "../../firebase";
import type { Item, ItemInput, ItemDepartment, ItemState } from "../types/item";
import type { Degree } from "../types/user";

const itemsRef = collection(db, "items");

function toItem(d: { id: string; data: () => any }): Item {
  return { ...(d.data() as Omit<Item, "id">), id: d.id };
}

const byName = (a: Item, b: Item) => a.name.localeCompare(b.name);

// ---------- Lectura ----------

// USUARIO: artículos abiertos + los exclusivos de su carrera
export async function getCatalogForUser(degree: Degree): Promise<Item[]> {
  const [open, mine] = await Promise.all([
    getDocs(query(itemsRef, where("exclusive", "==", false))),
    getDocs(query(itemsRef, where("exclusive_degrees", "array-contains", degree))),
  ]);

  const map = new Map<string, Item>();
  [...open.docs, ...mine.docs].forEach((d) => map.set(d.id, toItem(d)));
  return [...map.values()].sort(byName);
}

// ADMIN: artículos de sus departamentos
export async function getItemsForAdmin(
  departments: ItemDepartment[]
): Promise<Item[]> {
  if (departments.length === 0) return [];
  const snap = await getDocs(
    query(itemsRef, where("department", "in", departments))
  );
  return snap.docs.map(toItem).sort(byName);
}

export async function getItemById(id: string): Promise<Item | null> {
  const snap = await getDoc(doc(db, "items", id));
  return snap.exists() ? toItem(snap) : null;
}

// Para el escaneo QR (siguiente bloque)
export async function getItemByTag(tag: string): Promise<Item | null> {
  const q = query(collection(db, "items"), where("tag", "==", tag), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { ...(d.data() as Omit<Item, "id">), id: d.id };
}

// ---------- Etiqueta única ----------

const TAG_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin O/0/I/1

function randomTag(): string {
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += TAG_CHARS[Math.floor(Math.random() * TAG_CHARS.length)];
  }
  return `TRD-${code}`;
}

async function generateUniqueTag(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const tag = randomTag();
    const existing = await getItemByTag(tag);
    if (!existing) return tag;
  }
  throw new Error("No se ha podido generar una etiqueta única.");
}

// ---------- Escritura (admin) ----------

export type NewItemData = Omit<
  ItemInput,
  "tag" | "state" | "photo" | "id_admin"
> & {
  photo?: string;
  state?: ItemState;
};

export async function createItem(
  data: NewItemData,
  adminId: string
): Promise<string> {
  const tag = await generateUniqueTag();
  const ref = await addDoc(itemsRef, {
    ...data,
    tag,
    state: data.state ?? "AVAILABLE",
    photo: data.photo ?? "",
    id_admin: adminId,
  });
  return ref.id;
}

// En edición no se tocan tag, state ni id_admin
export async function updateItem(
  id: string,
  data: NewItemData
): Promise<void> {
  await updateDoc(doc(db, "items", id), data);
}

export async function deleteItem(id: string): Promise<void> {
  await deleteDoc(doc(db, "items", id));
}