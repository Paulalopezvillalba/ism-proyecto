import {
  arrayRemove, collection, deleteField, doc, getDoc, getDocs, runTransaction, serverTimestamp, writeBatch,
} from "firebase/firestore";
import { db } from "../../firebase";
import type { Admin } from "../types/admin";
import type { Loan } from "../types/loan";
import type { Item } from "../types/item";
import type { Return } from "../types/return";
import type { User } from "../types/user";
import { isReturnConfirmed } from "../utils/returns";
import { MAX_RETURN_PHOTOS, MAX_RETURN_PHOTO_DATA_URI_LENGTH } from "./photoService";
import { getLoanReturnDeadline } from "./loansService";

export interface LoanReturnDetails { loan: Loan; item: Item; userEmail: string }
export interface PendingReturnDetails extends LoanReturnDetails {
  returnRecord: Return;
  currentPhotos: string[];
  previousPhotos: string[];
  confirmedByEmail: string | null;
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
  const legacyPhoto = (record as Return & { photo?: unknown }).photo;
  return typeof legacyPhoto === "string" ? [legacyPhoto] : [];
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

/** Persists return photos and updates the loan and user state atomically. */
export async function completeUserReturn(loanId: string, returnId: string, userId: string, scannedItemId: string, photos: string[]): Promise<void> {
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
  await runTransaction(db, async (tx) => {
    const loanSnap = await tx.get(loanRef);
    if (!loanSnap.exists() || loanSnap.data().id_user !== userId) throw new Error("No se encontró el préstamo de esta devolución.");
    const loan = loanSnap.data() as Loan;
    const legacyPhotoDraft = loan.return_id === returnId && loan.return_status === "AWAITING_PHOTO";
    if ((loan.actived === false && !legacyPhotoDraft) || loan.id_user !== userId) throw new Error("El préstamo ya tiene una devolución o no te pertenece.");
    if (loan.id_item !== scannedItemId) throw new Error("El QR ya no corresponde al artículo del préstamo.");
    const [itemSnap, userSnap] = await Promise.all([
      tx.get(doc(db, "items", loan.id_item)),
      tx.get(userRef),
    ]);
    if (!itemSnap.exists()) throw new Error("El artículo del préstamo ya no existe.");
    if (!userSnap.exists()) throw new Error("No se ha encontrado tu perfil de usuario.");
    const loanedItems = userSnap.data().loaned_items;
    if (!legacyPhotoDraft && (!Array.isArray(loanedItems) || !loanedItems.includes(loan.id_item))) throw new Error("Este artículo ya no figura entre tus préstamos activos.");
    const deadline = loanReturnDeadline(loan);
    if (!deadline) throw new Error("No se pudo calcular la fecha límite del préstamo.");
    const late = now.getTime() > deadline.getTime() && loan.late_penalty_applied !== true;
    const punishment = Number(userSnap.data().punishment ?? 0);
    const returnData = {
      confirmed: false,
      date: serverTimestamp(),
      id_admin: null,
      id_loan: loanId,
      id_item: loan.id_item,
      photos,
    };
    // Replacing legacy drafts ensures the document contains only current return fields.
    tx.set(returnRef, returnData);
    tx.update(loanRef, {
      actived: false,
      return_id: returnId,
      return_status: "PENDING_CONFIRMATION",
      ...(late ? { late_penalty_applied: true } : {}),
    });
    tx.update(userRef, {
      loaned_items: arrayRemove(loan.id_item),
      last_return_id: returnId,
      ...(late ? {
        punishment: punishment + 1,
        blocked: punishment + 1 >= PENALTY_BLOCK_THRESHOLD,
        last_penalty_loan_id: loanId,
      } : {}),
    });
  });
}

/** Applies one late penalty to each loan that remains unreturned after its grace deadline. */
export async function applyExpiredLoanPenalties(loans: Loan[]): Promise<void> {
  const now = Date.now();
  for (const loan of loans) {
    const deadline = loanReturnDeadline(loan);
    if (!loan.id_user || loan.actived !== true || loan.late_penalty_applied || !deadline || now <= deadline.getTime()) continue;
    const applied = await runTransaction(db, async (tx) => {
      const loanRef = doc(db, "loans", loan.id);
      const userRef = doc(db, "users", loan.id_user);
      const loanSnap = await tx.get(loanRef);
      if (!loanSnap.exists()) return false;
      const currentLoan = loanSnap.data() as Loan;
      const currentDeadline = loanReturnDeadline(currentLoan);
      if (currentLoan.id_user !== loan.id_user || currentLoan.actived !== true || currentLoan.late_penalty_applied || !currentDeadline || now <= currentDeadline.getTime()) return false;
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) return false;
      const punishment = Number(userSnap.data().punishment ?? 0) + 1;
      tx.update(userRef, {
        punishment,
        blocked: punishment >= PENALTY_BLOCK_THRESHOLD,
        last_penalty_loan_id: loan.id,
      });
      tx.update(loanRef, { late_penalty_applied: true });
      return true;
    });
    if (applied) loan.late_penalty_applied = true;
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
  const [loansSnap, returnsSnap] = await Promise.all([getDocs(collection(db, "loans")), getDocs(collection(db, "returns"))]);
  const loans = loansSnap.docs.map((d) => ({ ...(d.data() as Omit<Loan, "id">), id: d.id }));
  const now = Date.now();
  const overdueCandidates = loans.filter((loan) => {
    const deadline = loanReturnDeadline(loan);
    return loan.actived === true && !loan.late_penalty_applied && !!deadline && now > deadline.getTime();
  });
  const overdueDetails = await Promise.all(overdueCandidates.map(getLoanDetails));
  await applyExpiredLoanPenalties(overdueDetails
    .filter((entry): entry is LoanReturnDetails => !!entry && departments.includes(entry.item.department))
    .map((entry) => entry.loan));
  const returns = returnsSnap.docs.map((d) => ({ ...(d.data() as Omit<Return, "id">), id: d.id }));
  const confirmerEmails = new Map<string, string>();
  const confirmerIds = [...new Set(returns
    .filter((returnRecord) => isReturnConfirmed(returnRecord) && returnRecord.id_admin)
    .map((returnRecord) => returnRecord.id_admin as string))];
  await Promise.all(confirmerIds.map(async (confirmerId) => {
    try {
      const confirmerSnap = await getDoc(doc(db, "admins", confirmerId));
      if (confirmerSnap.exists()) {
        const email = (confirmerSnap.data() as Admin).email;
        if (email) confirmerEmails.set(confirmerId, email);
      }
    } catch (error) {
      console.warn(`No se pudo cargar el correo del administrador ${confirmerId}.`, error);
    }
  }));
  const byLoanId = new Map(loans.map((loan) => [loan.id, loan]));
  const returnHistoryByItem = new Map<string, Return[]>();
  returns.forEach((returnRecord) => {
    const itemId = byLoanId.get(returnRecord.id_loan)?.id_item;
    if (!itemId) return;
    const history = returnHistoryByItem.get(itemId) ?? [];
    history.push(returnRecord);
    returnHistoryByItem.set(itemId, history);
  });
  const previousPhotosByReturnId = new Map<string, string[]>();
  returnHistoryByItem.forEach((history) => {
    history.sort((a, b) => (toDate(a.date)?.getTime() ?? 0) - (toDate(b.date)?.getTime() ?? 0));
    history.forEach((returnRecord, index) => {
      if (index > 0) previousPhotosByReturnId.set(returnRecord.id, photosOf(history[index - 1]));
    });
  });
  const returnedLoanIds = new Set(returns.map((entry) => entry.id_loan));
  const loansToReturn = (await Promise.all(loans.filter((loan) => loan.actived !== false && !returnedLoanIds.has(loan.id)).map(getLoanDetails)))
    .filter((entry): entry is LoanReturnDetails => !!entry && departments.includes(entry.item.department));
  const grouped = await Promise.all([false, true].map(async (confirmed) => {
    const entries = await Promise.all(returns.filter((entry) => isReturnConfirmed(entry) === confirmed && (confirmed || (entry as Return & { status?: string }).status !== "AWAITING_PHOTO")).map(async (returnRecord) => {
      const loan = byLoanId.get(returnRecord.id_loan);
      if (!loan) return null;
      const details = await getLoanDetails(loan);
      if (!details || !departments.includes(details.item.department)) return null;
      return {
        ...details,
        returnRecord,
        currentPhotos: photosOf(returnRecord),
        previousPhotos: previousPhotosByReturnId.get(returnRecord.id) ?? [],
        confirmedByEmail: returnRecord.id_admin ? confirmerEmails.get(returnRecord.id_admin) ?? null : null,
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
  if (!freshReturn.exists() || isReturnConfirmed({ ...(freshReturn.data() as Omit<Return, "id">), id: freshReturn.id })) throw new Error("La devolución ya fue confirmada o ya no existe.");
  if (!photosOf({ ...(freshReturn.data() as Omit<Return, "id">), id: freshReturn.id }).length) throw new Error("La devolución todavía no tiene fotos.");
  const batch = writeBatch(db);
  batch.update(doc(db, "returns", returnRecord.id), {
    confirmed: true,
    id_admin: adminId,
    id_item: loan.id_item,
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
  batch.update(doc(db, "loans", returnRecord.id_loan), { actived: false, return_status: "CONFIRMED" });
  batch.update(doc(db, "users", loan.id_user), { loaned_items: arrayRemove(loan.id_item) });
  batch.update(itemRef, { state: "AVAILABLE" });
  await batch.commit();
}
