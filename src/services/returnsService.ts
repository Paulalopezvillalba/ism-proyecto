import {
  arrayRemove, collection, doc, getDoc, getDocs, runTransaction, writeBatch,
} from "firebase/firestore";
import { db } from "../../firebase";
import type { Admin } from "../types/admin";
import type { Loan } from "../types/loan";
import type { Item } from "../types/item";
import type { Return } from "../types/return";
import type { User } from "../types/user";

export interface LoanReturnDetails {
  loan: Loan;
  item: Item;
  userEmail: string;
}

export interface PendingReturnDetails extends LoanReturnDetails {
  returnRecord: Return;
}

export interface ReturnsOverview {
  loansToReturn: LoanReturnDetails[];
  returnsToConfirm: PendingReturnDetails[];
  confirmedReturns: PendingReturnDetails[];
}

export interface UserReturnEligibility {
  loan?: Loan;
  item: Item;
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
    const item = itemSnap.data() as Item;
    tx.update(loanRef, { actived: false, return_id: returnRef.id, return_status: "AWAITING_PHOTO" });
    tx.update(userRef, { loaned_items: arrayRemove(loan.id_item) });
    tx.set(returnRef, {
      date: new Date().toISOString(), confirmed: false, status: "AWAITING_PHOTO", photo: "",
      id_loan: loanId, id_item: item.id, id_user: userId, department: item.department, id_admin: null,
    });
  });
  return returnRef.id;
}

export async function completeUserReturn(loanId: string, returnId: string, userId: string, photo: string): Promise<void> {
  if (!photo.startsWith("data:image/")) throw new Error("Añade una foto del estado del artículo para continuar.");
  const returnRef = doc(db, "returns", returnId);
  const loanRef = doc(db, "loans", loanId);
  await runTransaction(db, async (tx) => {
    const loanSnap = await tx.get(loanRef);
    if (!loanSnap.exists() || loanSnap.data().id_user !== userId) throw new Error("No se encontró el préstamo de esta devolución.");
    const loan = loanSnap.data() as Loan;
    if (loan.return_id !== returnId || loan.return_status !== "AWAITING_PHOTO") throw new Error("La devolución ya se completó o no te pertenece.");
    tx.update(returnRef, { photo, status: "PENDING_CONFIRMATION", photo_uploaded_at: new Date().toISOString() });
    tx.update(loanRef, { return_status: "PENDING_CONFIRMATION" });
  });
}

async function getLoanDetails(loan: Loan): Promise<LoanReturnDetails | null> {
  if (typeof loan.id_item !== "string" || !loan.id_item.trim()) {
    console.warn(`Préstamo ${loan.id} ignorado: no tiene id_item.`);
    return null;
  }
  try {
    const [itemSnap, userSnap] = await Promise.all([
      getDoc(doc(db, "items", loan.id_item)),
      typeof loan.id_user === "string" && loan.id_user.trim()
        ? getDoc(doc(db, "users", loan.id_user))
        : Promise.resolve(null),
    ]);
    if (!itemSnap.exists()) {
      console.warn(`Préstamo ${loan.id}: no existe el artículo ${loan.id_item}.`);
      return null;
    }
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

  const [loansSnap, returnsSnap] = await Promise.all([
    getDocs(collection(db, "loans")),
    getDocs(collection(db, "returns")),
  ]);
  const returns = returnsSnap.docs.map((d) => ({ ...(d.data() as Omit<Return, "id">), id: d.id }));
  const loans = loansSnap.docs.map((d) => ({ ...(d.data() as Omit<Loan, "id">), id: d.id }));
  const byLoanId = new Map(loans.map((loan) => [loan.id, loan]));
  const returnedLoanIds = new Set(returns.map((entry) => entry.id_loan));
  const loansToReturn = (await Promise.all(loans
    .filter((loan) => loan.actived !== false && !returnedLoanIds.has(loan.id))
    .map(getLoanDetails))).filter((entry): entry is LoanReturnDetails => !!entry && departments.includes(entry.item.department));
  const grouped = await Promise.all([false, true].map(async (confirmed) => {
    const entries = await Promise.all(returns.filter((entry) => entry.confirmed === confirmed && (confirmed || entry.status !== "AWAITING_PHOTO")).map(async (returnRecord) => {
      const loan = byLoanId.get(returnRecord.id_loan);
      if (!loan) {
        console.warn(`Devolución ${returnRecord.id}: no existe el préstamo ${returnRecord.id_loan}.`);
        return null;
      }
      const details = await getLoanDetails(loan);
      return details && departments.includes(details.item.department)
        ? { ...details, returnRecord }
        : null;
    }));
    return entries.filter((entry): entry is PendingReturnDetails => entry !== null);
  }));
  const [returnsToConfirm, confirmedReturns] = grouped;

  return { loansToReturn, returnsToConfirm, confirmedReturns };
}

export async function confirmReturn(returnRecord: Return, adminId: string): Promise<void> {
  const adminSnap = await getDoc(doc(db, "admins", adminId));
  if (!adminSnap.exists()) throw new Error("Solo los administradores pueden confirmar devoluciones.");
  const departments = (adminSnap.data() as Admin).departments ?? [];
  const loanSnap = await getDoc(doc(db, "loans", returnRecord.id_loan));
  if (!loanSnap.exists()) throw new Error("El préstamo asociado ya no existe.");
  const loan = loanSnap.data() as Loan;
  if (typeof loan.id_item !== "string" || !loan.id_item.trim()) {
    throw new Error("Este préstamo no tiene un artículo asociado.");
  }
  const itemRef = doc(db, "items", loan.id_item);
  const itemSnap = await getDoc(itemRef);
  if (!itemSnap.exists() || !departments.includes((itemSnap.data() as Item).department)) {
    throw new Error("El artículo no pertenece a uno de tus departamentos.");
  }
  const freshReturn = await getDoc(doc(db, "returns", returnRecord.id));
  if (!freshReturn.exists() || (freshReturn.data() as Return).confirmed) {
    throw new Error("La devolución ya fue confirmada o ya no existe.");
  }
  if ((freshReturn.data() as Return).status === "AWAITING_PHOTO") {
    throw new Error("La devolución todavía no tiene la foto del artículo.");
  }

  const batch = writeBatch(db);
  batch.update(doc(db, "returns", returnRecord.id), { confirmed: true, status: "CONFIRMED", id_admin: adminId, confirmed_at: new Date().toISOString() });
  batch.update(doc(db, "loans", returnRecord.id_loan), { actived: false, return_status: "CONFIRMED" });
  batch.update(doc(db, "users", loan.id_user), { loaned_items: arrayRemove(loan.id_item) });
  batch.update(itemRef, { state: "AVAILABLE" });
  await batch.commit();
}
