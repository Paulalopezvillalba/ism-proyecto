import {
  arrayRemove, collection, doc, getDoc, getDocs, runTransaction, Timestamp, writeBatch,
} from "firebase/firestore";
import { db } from "../../firebase";
import type { Admin } from "../types/admin";
import type { Loan } from "../types/loan";
import type { Item } from "../types/item";
import type { Return } from "../types/return";
import type { User } from "../types/user";
import { MAX_RETURN_PHOTOS, MAX_RETURN_PHOTO_DATA_URI_LENGTH } from "./photoService";
import { getLoanReturnDeadline } from "./loansService";

export interface LoanReturnDetails { loan: Loan; item: Item; userEmail: string }
export interface PendingReturnDetails extends LoanReturnDetails {
  returnRecord: Return;
  currentPhotos: string[];
  previousPhotos: string[];
}
export interface ReturnsOverview {
  loansToReturn: LoanReturnDetails[];
  returnsToConfirm: PendingReturnDetails[];
  confirmedReturns: PendingReturnDetails[];
}
export interface UserReturnEligibility { loan?: Loan; item: Item }

const PENALTY_BLOCK_THRESHOLD = 3;

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (value && typeof value === "object" && "toDate" in value && typeof (value as { toDate?: unknown }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

function loanReturnDeadline(loan: Loan): Date | null {
  const storedDeadline = toDate(loan.return_grace_deadline);
  if (storedDeadline) return storedDeadline;
  const originalLimit = toDate(loan.limit_date);
  return originalLimit ? getLoanReturnDeadline(originalLimit) : null;
}

function photosOf(record: Return): string[] {
  if (Array.isArray(record.photos)) return record.photos.filter((photo) => typeof photo === "string");
  return record.photo ? [record.photo] : [];
}

export async function getUserReturnEligibility(loanId: string, userId: string): Promise<UserReturnEligibility> {
  const loanSnap = await getDoc(doc(db, "loans", loanId));
  if (!loanSnap.exists()) throw new Error("El préstamo ya no existe.");
  const loan = { ...(loanSnap.data() as Omit<Loan, "id">), id: loanSnap.id };
  if (loan.id_user !== userId) throw new Error("Este préstamo no te pertenece.");
  if (loan.actived === false) throw new Error("Este préstamo ya tiene una devolución pendiente o confirmada.");
  const itemSnap = await getDoc(doc(db, "items", loan.id_item));
  if (!itemSnap.exists()) throw new Error("El artículo del préstamo ya no existe.");
  return { loan, item: { ...(itemSnap.data() as Omit<Item, "id">), id: itemSnap.id } };
}

/** QR is checked against both this user's active loan and its item in one transaction. */
export async function beginUserReturn(loanId: string, userId: string, scannedItemId: string): Promise<string> {
  const loanRef = doc(db, "loans", loanId);
  const returnRef = doc(collection(db, "returns"));
  const userRef = doc(db, "users", userId);
  await runTransaction(db, async (tx) => {
    const loanSnap = await tx.get(loanRef);
    if (!loanSnap.exists()) throw new Error("El préstamo ya no existe.");
    const loan = loanSnap.data() as Loan;
    if (loan.id_user !== userId) throw new Error("Este préstamo no te pertenece.");
    if (loan.actived === false) throw new Error("Este préstamo ya tiene una devolución pendiente o confirmada.");
    if (loan.id_item !== scannedItemId) throw new Error("El QR no corresponde al artículo de este préstamo.");
    const returnDeadline = loanReturnDeadline(loan);
    if (!returnDeadline || Date.now() > returnDeadline.getTime()) throw new Error("Ha terminado el plazo de devolución, incluidos los tres días laborables de margen.");
    const itemSnap = await tx.get(doc(db, "items", loan.id_item));
    if (!itemSnap.exists()) throw new Error("El artículo del préstamo ya no existe.");
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists()) throw new Error("No se ha encontrado tu perfil de usuario.");
    const loanedItems = userSnap.data().loaned_items;
    if (!Array.isArray(loanedItems) || !loanedItems.includes(loan.id_item)) throw new Error("Este artículo no figura entre tus préstamos activos.");
    // QR validation is read-only. The loan and return change only after photo submission.
  });
  return returnRef.id;
}

/** Persists the completed request and its item photo history atomically. */
export async function completeUserReturn(loanId: string, returnId: string, userId: string, scannedItemId: string, photos: string[]): Promise<Date> {
  if (!photos.length) {
    throw new Error("Añade al menos una foto del estado del artículo para continuar.");
  }
  if (photos.length > MAX_RETURN_PHOTOS) throw new Error(`Puedes adjuntar un máximo de ${MAX_RETURN_PHOTOS} fotos.`);
  if (photos.some((photo) => !photo.startsWith("data:image/") || photo.length > MAX_RETURN_PHOTO_DATA_URI_LENGTH)) {
    throw new Error("Una de las fotos no es válida o supera el tamaño máximo. Selecciona otra imagen.");
  }
  const returnRef = doc(db, "returns", returnId);
  const loanRef = doc(db, "loans", loanId);
  const userRef = doc(db, "users", userId);
  const now = new Date();
  let confirmationDeadline: Date | null = null;
  await runTransaction(db, async (tx) => {
    const loanSnap = await tx.get(loanRef);
    if (!loanSnap.exists() || loanSnap.data().id_user !== userId) throw new Error("No se encontró el préstamo de esta devolución.");
    const loan = loanSnap.data() as Loan;
    const legacyPhotoDraft = loan.return_id === returnId && loan.return_status === "AWAITING_PHOTO";
    if ((loan.actived === false && !legacyPhotoDraft) || loan.id_user !== userId) throw new Error("El préstamo ya tiene una devolución o no te pertenece.");
    if (loan.id_item !== scannedItemId) throw new Error("El QR ya no corresponde al artículo del préstamo.");
    const returnDeadline = loanReturnDeadline(loan);
    if (!returnDeadline || now.getTime() > returnDeadline.getTime()) throw new Error("Ha terminado el plazo de devolución, incluidos los tres días laborables de margen.");
    confirmationDeadline = returnDeadline;
    const photosRef = doc(db, "photos", loan.id_item);
    const [itemSnap, userSnap, photosSnap] = await Promise.all([
      tx.get(doc(db, "items", loan.id_item)),
      tx.get(userRef),
      tx.get(photosRef),
    ]);
    if (!itemSnap.exists()) throw new Error("El artículo del préstamo ya no existe.");
    if (!userSnap.exists()) throw new Error("No se ha encontrado tu perfil de usuario.");
    const loanedItems = userSnap.data().loaned_items;
    if (!legacyPhotoDraft && (!Array.isArray(loanedItems) || !loanedItems.includes(loan.id_item))) throw new Error("Este artículo ya no figura entre tus préstamos activos.");
    const item = itemSnap.data() as Item;
    const returnData = {
      id_loan: loanId, id_item: loan.id_item, id_user: userId, department: item.department,
      date: Timestamp.fromDate(now), confirmed: false, status: "PENDING_CONFIRMATION",
      photos,
      photo_uploaded_at: Timestamp.fromDate(now),
      confirmation_deadline: Timestamp.fromDate(returnDeadline), penalty_applied: false, id_admin: null,
    };
    if (legacyPhotoDraft) tx.update(returnRef, returnData);
    else tx.set(returnRef, returnData);
    tx.update(loanRef, { actived: false, return_id: returnId, return_status: "PENDING_CONFIRMATION", return_deadline: Timestamp.fromDate(returnDeadline) });
    tx.update(userRef, { loaned_items: arrayRemove(loan.id_item), last_return_id: returnId });
    const history = (photosSnap.data()?.returns ?? []) as { return_id?: string; date?: unknown; photos?: string[] }[];
    const nextHistory = [
      ...history.filter((entry) => entry.return_id !== returnId),
      { return_id: returnId, date: Timestamp.fromDate(now), photos },
    ].slice(-2);
    tx.set(photosRef, {
      id_item: loan.id_item,
      returns: nextHistory,
    }, { merge: true });
  });
  if (!confirmationDeadline) throw new Error("No se pudo calcular la fecha límite de devolución.");
  return confirmationDeadline;
}

/** Users can apply their own overdue return penalty without reading the admin-only returns collection. */
export async function applyExpiredReturnPenaltiesForUser(userId: string, loans: Loan[]): Promise<void> {
  const now = Date.now();
  for (const loan of loans) {
    const deadline = toDate(loan.return_deadline);
    if (loan.id_user !== userId || loan.return_status !== "PENDING_CONFIRMATION" || loan.return_penalty_applied || !deadline || now <= deadline.getTime()) continue;
    await runTransaction(db, async (tx) => {
      const loanRef = doc(db, "loans", loan.id);
      const userRef = doc(db, "users", userId);
      const loanSnap = await tx.get(loanRef);
      if (!loanSnap.exists()) return;
      const currentLoan = loanSnap.data() as Loan;
      const currentDeadline = toDate(currentLoan.return_deadline);
      if (currentLoan.return_penalty_applied || currentLoan.return_status !== "PENDING_CONFIRMATION" || !currentDeadline || now <= currentDeadline.getTime()) return;
      if (!currentLoan.return_id) return;
      const returnRef = doc(db, "returns", currentLoan.return_id);
      const returnSnap = await tx.get(returnRef);
      if (!returnSnap.exists()) return;
      const currentReturn = returnSnap.data() as Return;
      const returnDeadline = toDate(currentReturn.confirmation_deadline);
      if (currentReturn.confirmed || currentReturn.penalty_applied || !returnDeadline || now <= returnDeadline.getTime()) return;
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) return;
      const punishment = Number(userSnap.data().punishment ?? 0) + 1;
      tx.update(userRef, {
        punishment,
        blocked: punishment >= PENALTY_BLOCK_THRESHOLD,
        last_penalty_return_id: currentLoan.return_id,
      });
      tx.update(loanRef, { return_penalty_applied: true });
      tx.update(returnRef, { penalty_applied: true, penalty_applied_at: Timestamp.fromDate(new Date(now)) });
    });
  }
}

export async function applyExpiredReturnPenalties(returns: Return[]): Promise<void> {
  const now = Date.now();
  for (const record of returns) {
    const deadline = toDate(record.confirmation_deadline);
    if (record.confirmed || record.penalty_applied || record.status === "AWAITING_PHOTO" || !deadline || now <= deadline.getTime()) continue;
    await runTransaction(db, async (tx) => {
      const returnRef = doc(db, "returns", record.id);
      const fresh = await tx.get(returnRef);
      if (!fresh.exists()) return;
      const current = fresh.data() as Return;
      const freshDeadline = toDate(current.confirmation_deadline);
      if (current.confirmed || current.penalty_applied || !freshDeadline || now <= freshDeadline.getTime()) return;
      if (!current.id_user) return;
      const loanRef = doc(db, "loans", current.id_loan);
      const loanSnap = await tx.get(loanRef);
      if (!loanSnap.exists()) return;
      if ((loanSnap.data() as Loan).return_penalty_applied) {
        tx.update(returnRef, { penalty_applied: true });
        return;
      }
      const userRef = doc(db, "users", current.id_user);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) return;
      const punishment = Number(userSnap.data().punishment ?? 0) + 1;
      tx.update(userRef, { punishment, blocked: punishment >= PENALTY_BLOCK_THRESHOLD });
      tx.update(loanRef, { return_penalty_applied: true });
      tx.update(returnRef, { penalty_applied: true, penalty_applied_at: Timestamp.fromDate(new Date(now)) });
    });
  }
}

async function getLoanDetails(loan: Loan): Promise<LoanReturnDetails | null> {
  if (!loan.id_item?.trim()) return null;
  try {
    const [itemSnap, userSnap] = await Promise.all([
      getDoc(doc(db, "items", loan.id_item)),
      loan.id_user?.trim() ? getDoc(doc(db, "users", loan.id_user)) : Promise.resolve(null),
    ]);
    if (!itemSnap.exists()) return null;
    const item = { ...(itemSnap.data() as Omit<Item, "id">), id: itemSnap.id };
    const user = userSnap?.exists() ? userSnap.data() as User : null;
    return { loan, item, userEmail: user?.email ?? "Correo no disponible" };
  } catch (error) {
    console.warn(`No se pudieron cargar los datos del préstamo ${loan.id}.`, error);
    return null;
  }
}

export async function getReturnsOverview(adminId: string): Promise<ReturnsOverview> {
  const adminSnap = await getDoc(doc(db, "admins", adminId));
  if (!adminSnap.exists()) throw new Error("Solo los administradores pueden gestionar devoluciones.");
  const departments = (adminSnap.data() as Admin).departments ?? [];
  if (!departments.length) return { loansToReturn: [], returnsToConfirm: [], confirmedReturns: [] };
  const [loansSnap, initialReturnsSnap] = await Promise.all([getDocs(collection(db, "loans")), getDocs(collection(db, "returns"))]);
  const initialReturns = initialReturnsSnap.docs.map((d) => ({ ...(d.data() as Omit<Return, "id">), id: d.id }));
  await applyExpiredReturnPenalties(initialReturns.filter((entry) => !!entry.department && departments.includes(entry.department)));
  const returnsSnap = await getDocs(collection(db, "returns"));
  const returns = returnsSnap.docs.map((d) => ({ ...(d.data() as Omit<Return, "id">), id: d.id }));
  const loans = loansSnap.docs.map((d) => ({ ...(d.data() as Omit<Loan, "id">), id: d.id }));
  const byLoanId = new Map(loans.map((loan) => [loan.id, loan]));
  const returnedLoanIds = new Set(returns.map((entry) => entry.id_loan));
  const loansToReturn = (await Promise.all(loans.filter((loan) => loan.actived !== false && !returnedLoanIds.has(loan.id)).map(getLoanDetails)))
    .filter((entry): entry is LoanReturnDetails => !!entry && departments.includes(entry.item.department));
  const grouped = await Promise.all([false, true].map(async (confirmed) => {
    const entries = await Promise.all(returns.filter((entry) => entry.confirmed === confirmed && (confirmed || entry.status !== "AWAITING_PHOTO")).map(async (returnRecord) => {
      const loan = byLoanId.get(returnRecord.id_loan);
      if (!loan) return null;
      const details = await getLoanDetails(loan);
      if (!details || !departments.includes(details.item.department)) return null;
      const historySnap = await getDoc(doc(db, "photos", details.item.id));
      const history = (historySnap.data()?.returns ?? []) as { return_id?: string; photos?: string[] }[];
      const historyIndex = history.findIndex((entry) => entry.return_id === returnRecord.id);
      return {
        ...details,
        returnRecord,
        currentPhotos: historyIndex >= 0 ? history[historyIndex].photos ?? [] : photosOf(returnRecord),
        previousPhotos: historyIndex > 0 ? history[historyIndex - 1].photos ?? [] : returnRecord.previous_photos ?? [],
      };
    }));
    return entries.filter((entry): entry is PendingReturnDetails => entry !== null);
  }));
  return { loansToReturn, returnsToConfirm: grouped[0], confirmedReturns: grouped[1] };
}

export async function confirmReturn(returnRecord: Return, adminId: string): Promise<void> {
  const adminSnap = await getDoc(doc(db, "admins", adminId));
  if (!adminSnap.exists()) throw new Error("Solo los administradores pueden confirmar devoluciones.");
  const departments = (adminSnap.data() as Admin).departments ?? [];
  const loanSnap = await getDoc(doc(db, "loans", returnRecord.id_loan));
  if (!loanSnap.exists()) throw new Error("El préstamo asociado ya no existe.");
  const loan = loanSnap.data() as Loan;
  if (!loan.id_item?.trim()) throw new Error("Este préstamo no tiene un artículo asociado.");
  const itemRef = doc(db, "items", loan.id_item);
  const itemSnap = await getDoc(itemRef);
  if (!itemSnap.exists() || !departments.includes((itemSnap.data() as Item).department)) throw new Error("El artículo no pertenece a uno de tus departamentos.");
  const freshReturn = await getDoc(doc(db, "returns", returnRecord.id));
  if (!freshReturn.exists() || (freshReturn.data() as Return).confirmed) throw new Error("La devolución ya fue confirmada o ya no existe.");
  const current = freshReturn.data() as Return;
  if (current.status === "AWAITING_PHOTO") throw new Error("La devolución todavía no tiene fotos.");
  await applyExpiredReturnPenalties([{ ...current, id: returnRecord.id }]);
  const batch = writeBatch(db);
  batch.update(doc(db, "returns", returnRecord.id), { confirmed: true, status: "CONFIRMED", id_admin: adminId, confirmed_at: Timestamp.now() });
  batch.update(doc(db, "loans", returnRecord.id_loan), { actived: false, return_status: "CONFIRMED" });
  batch.update(doc(db, "users", loan.id_user), { loaned_items: arrayRemove(loan.id_item) });
  batch.update(itemRef, { state: "AVAILABLE" });
  await batch.commit();
}
