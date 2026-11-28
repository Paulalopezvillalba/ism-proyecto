import {
  arrayUnion, collection, doc, runTransaction, Timestamp,
} from "firebase/firestore";
import { db } from "../../firebase";
import type { Item } from "../types/item";
import type { User } from "../types/user";
import { addDays, endOfDay, startOfDay } from "../utils/dates";

export const MAX_ACTIVE_LOANS = 10;
export const GRACE_DAYS = 3; // días extra de margen tras la fecha límite

/** Último día para devolver el préstamo: tres días laborables tras su fecha límite. */
export function getLoanReturnDeadline(limitDate: Date): Date {
  const deadline = new Date(limitDate);
  let remaining = GRACE_DAYS;
  while (remaining > 0) {
    deadline.setDate(deadline.getDate() + 1);
    if (deadline.getDay() !== 0 && deadline.getDay() !== 6) remaining -= 1;
  }
  deadline.setHours(23, 59, 59, 999);
  return deadline;
}

export type LoanErrorCode =
  | "ITEM_NOT_FOUND"
  | "USER_NOT_FOUND"
  | "ITEM_NOT_AVAILABLE"
  | "USER_BLOCKED"
  | "NOT_ALLOWED_DEGREE"
  | "MAX_LOANS"
  | "INVALID_DATE";

export const LOAN_ERROR_MESSAGES: Record<LoanErrorCode, string> = {
  ITEM_NOT_FOUND: "El artículo ya no existe.",
  USER_NOT_FOUND: "No se ha encontrado tu perfil de usuario.",
  ITEM_NOT_AVAILABLE: "Este artículo ya no está disponible. Es posible que otra persona lo haya solicitado antes.",
  USER_BLOCKED: "Tu cuenta está bloqueada y no puedes solicitar préstamos.",
  NOT_ALLOWED_DEGREE: "Este artículo es de acceso exclusivo para otras carreras.",
  MAX_LOANS: `Ya tienes ${MAX_ACTIVE_LOANS} préstamos activos, que es el máximo permitido. Devuelve algún artículo para poder solicitar otro.`,
  INVALID_DATE: "La fecha de devolución no es válida para este artículo.",
};

export class LoanError extends Error {
  code: LoanErrorCode;
  constructor(code: LoanErrorCode) {
    super(code);
    this.name = "LoanError";
    this.code = code;
  }
}

type CreateLoanParams = {
  itemId: string;
  userId: string;
  endDate: Date; // día elegido como fecha límite de devolución
};

export async function createLoan({ itemId, userId, endDate }: CreateLoanParams): Promise<string> {
  const itemRef = doc(db, "items", itemId);
  const userRef = doc(db, "users", userId);
  const loanRef = doc(collection(db, "loans")); // id generado de antemano

  await runTransaction(db, async (tx) => {
    // En una transacción, primero se leen los documentos y después se escribe
    const itemSnap = await tx.get(itemRef);
    const userSnap = await tx.get(userRef);

    if (!itemSnap.exists()) throw new LoanError("ITEM_NOT_FOUND");
    if (!userSnap.exists()) throw new LoanError("USER_NOT_FOUND");

    const item = itemSnap.data() as Omit<Item, "id">;
    const user = userSnap.data() as Omit<User, "id">;

    if (item.state !== "AVAILABLE") throw new LoanError("ITEM_NOT_AVAILABLE");
    if (user.blocked) throw new LoanError("USER_BLOCKED");
    if (item.exclusive && !(item.exclusive_degrees ?? []).includes(user.degree)) {
      throw new LoanError("NOT_ALLOWED_DEGREE");
    }
    if ((user.loaned_items ?? []).length >= MAX_ACTIVE_LOANS) {
      throw new LoanError("MAX_LOANS");
    }

    // La fecha fin debe estar entre hoy y hoy + num_days_limit
    const now = new Date();
    const today = startOfDay(now);
    const chosen = startOfDay(endDate);
    const maxDay = addDays(today, item.num_days_limit);
    if (chosen < today || chosen > maxDay) throw new LoanError("INVALID_DATE");

    tx.set(loanRef, {
      id: loanRef.id,
      id_item: itemId,
      id_user: userId,
      start_date: Timestamp.fromDate(now),
      limit_date: Timestamp.fromDate(endOfDay(chosen)), // vale hasta el final de ese día
      return_grace_deadline: Timestamp.fromDate(getLoanReturnDeadline(endOfDay(chosen))),
      actived: true,
    });
    tx.update(itemRef, { state: "LOANED" });
    tx.update(userRef, { loaned_items: arrayUnion(itemId) });
  });

  return loanRef.id;
}
