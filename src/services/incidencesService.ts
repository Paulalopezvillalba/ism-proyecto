import {
  arrayRemove, collection, deleteField, doc, getDoc, writeBatch,
} from "firebase/firestore";
import { db } from "../../firebase";
import type { Admin } from "../types/admin";
import type { IncidenceType } from "../types/incidence";
import type { Item } from "../types/item";
import type { Loan } from "../types/loan";
import type { Return } from "../types/return";
import type { User } from "../types/user";
import { isReturnConfirmed } from "../utils/returns";

const BLOCK_THRESHOLD = 3;

export interface CreateIncidenceParams {
  returnId: string;
  type: IncidenceType;
  description: string;
  applyPunishment: boolean;
  adminId: string;
}

/**
 * Crea una incidencia sobre una devolución pendiente.
 * Efectos secundarios (en un solo batch atómico):
 *  - Crea el documento en "incidences".
 *  - Marca la devolución como confirmada.
 *  - Devuelve el artículo a AVAILABLE.
 *  - Si applyPunishment: suma 1 al punishment del alumno y recalcula blocked.
 */
export async function createIncidence(
  params: CreateIncidenceParams
): Promise<string> {
  const { returnId, type, description, applyPunishment, adminId } = params;

  const desc = description.trim();
  if (!desc) throw new Error("La descripción es obligatoria.");
  if (desc.length < 10) {
    throw new Error("La descripción debe tener al menos 10 caracteres.");
  }

  // 1. Verificar admin
  const adminSnap = await getDoc(doc(db, "admins", adminId));
  if (!adminSnap.exists()) {
    throw new Error("Solo los administradores pueden crear incidencias.");
  }
  const departments = (adminSnap.data() as Admin).departments ?? [];
  if (!departments.length) {
    throw new Error("No tienes departamentos asignados.");
  }

  // 2. Cargar devolución
  const returnSnap = await getDoc(doc(db, "returns", returnId));
  if (!returnSnap.exists()) {
    throw new Error("La devolución ya no existe.");
  }
  const returnRecord: Return = {
    ...(returnSnap.data() as Omit<Return, "id">),
    id: returnSnap.id,
  };
  if (isReturnConfirmed(returnRecord)) {
    throw new Error("La devolución ya fue confirmada.");
  }
  if (!Array.isArray(returnRecord.photos) || returnRecord.photos.length === 0) {
    throw new Error("Adjunta la foto del estado del artículo antes de registrar la incidencia.");
  }

  // 3. Cargar préstamo asociado
  const loanSnap = await getDoc(doc(db, "loans", returnRecord.id_loan));
  if (!loanSnap.exists()) {
    throw new Error("El préstamo asociado ya no existe.");
  }
  const loan: Loan = {
    ...(loanSnap.data() as Omit<Loan, "id">),
    id: loanSnap.id,
  };
  if (typeof loan.id_item !== "string" || !loan.id_item.trim()) {
    throw new Error("El préstamo no tiene artículo asociado.");
  }

  // 4. Cargar artículo y usuario en paralelo
  const itemSnap = await getDoc(doc(db, "items", loan.id_item));

  if (!itemSnap.exists()) {
    throw new Error("El artículo del préstamo ya no existe.");
  }
  const item: Item = {
    ...(itemSnap.data() as Omit<Item, "id">),
    id: itemSnap.id,
  };

  // 5. Verificar que el artículo pertenece a un departamento del admin
  // (esta comprobación no se persiste en el doc de incidence; es solo de seguridad)
  if (!departments.includes(item.department)) {
    throw new Error("El artículo no pertenece a uno de tus departamentos.");
  }

  // 6. Si hay que penalizar, leer el usuario actualizado.
  let user: User | null = null;
  const userSnap = applyPunishment
    ? await getDoc(doc(db, "users", loan.id_user))
    : null;
  if (applyPunishment && userSnap?.exists()) {
    user = {
      ...(userSnap.data() as Omit<User, "id">),
      id: userSnap.id,
    };
  }

  // 7. Batch atómico
  const batch = writeBatch(db);
  const incidenceRef = doc(collection(db, "incidences"));

  // Persistimos también el ID del documento como campo para consultarlo desde Firestore.
  batch.set(incidenceRef, {
    id: incidenceRef.id,
    date: new Date(),
    type,
    description: desc,
    id_user: loan.id_user,
    id_return: returnId,
  });

  batch.update(doc(db, "returns", returnId), {
    confirmed: true,
    id_admin: adminId,
    id_item: item.id,
    status: deleteField(),
    photo: deleteField(),
    id_user: deleteField(),
    department: deleteField(),
    confirmed_at: deleteField(),
    confirmation_deadline: deleteField(),
    penalty_applied: deleteField(),
    penalty_applied_at: deleteField(),
    previous_photos: deleteField(),
  });
  batch.update(doc(db, "loans", loan.id), { actived: false, return_status: "CONFIRMED" });
  batch.update(doc(db, "users", loan.id_user), {
    loaned_items: arrayRemove(loan.id_item),
    ...(applyPunishment && user ? {
      punishment: (user.punishment ?? 0) + 1,
      blocked: (user.punishment ?? 0) + 1 >= BLOCK_THRESHOLD,
    } : {}),
  });
  batch.update(doc(db, "items", item.id), { state: "AVAILABLE" });

  await batch.commit();
  return incidenceRef.id;
}
