import {
  addDoc, collection, doc, getDoc, getDocs, query, where, writeBatch,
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
  if (!departments.length) return { loansToReturn: [], returnsToConfirm: [] };

  const [loansSnap, returnsSnap] = await Promise.all([
    getDocs(collection(db, "loans")),
    getDocs(collection(db, "returns")),
  ]);
  const returns = returnsSnap.docs.map((d) => ({ ...(d.data() as Omit<Return, "id">), id: d.id }));
  const loans = loansSnap.docs.map((d) => ({ ...(d.data() as Omit<Loan, "id">), id: d.id }));
  const returnedLoanIds = new Set(returns.map((entry) => entry.id_loan));
  const byLoanId = new Map(loans.map((loan) => [loan.id, loan]));

  const loansToReturn = (await Promise.all(
    loans.filter((loan) => !returnedLoanIds.has(loan.id)).map(getLoanDetails)
  )).filter((entry): entry is LoanReturnDetails => !!entry && departments.includes(entry.item.department));

  const returnsToConfirm = (await Promise.all(returns
    .filter((entry) => !entry.confirmed)
    .map(async (returnRecord) => {
      const loan = byLoanId.get(returnRecord.id_loan);
      if (!loan) {
        console.warn(`Devolución ${returnRecord.id}: no existe el préstamo ${returnRecord.id_loan}.`);
        return null;
      }
      const details = await getLoanDetails(loan);
      return details && departments.includes(details.item.department)
        ? { ...details, returnRecord }
        : null;
    }))).filter((entry): entry is PendingReturnDetails => entry !== null);

  return { loansToReturn, returnsToConfirm };
}

export async function createReturn(loanId: string, adminId: string): Promise<void> {
  const adminSnap = await getDoc(doc(db, "admins", adminId));
  if (!adminSnap.exists()) throw new Error("Solo los administradores pueden crear devoluciones.");
  const departments = (adminSnap.data() as Admin).departments ?? [];
  const loanSnap = await getDoc(doc(db, "loans", loanId));
  if (!loanSnap.exists()) throw new Error("El préstamo ya no existe.");
  const loan = { ...(loanSnap.data() as Omit<Loan, "id">), id: loanSnap.id };
  if (typeof loan.id_item !== "string" || !loan.id_item.trim()) {
    throw new Error("Este préstamo no tiene un artículo asociado y no se puede devolver.");
  }
  const itemSnap = await getDoc(doc(db, "items", loan.id_item));
  if (!itemSnap.exists() || !departments.includes((itemSnap.data() as Item).department)) {
    throw new Error("El artículo no pertenece a uno de tus departamentos.");
  }
  const existing = await getDocs(query(collection(db, "returns"), where("id_loan", "==", loanId)));
  if (!existing.empty) throw new Error("Este préstamo ya tiene una devolución registrada.");
  await addDoc(collection(db, "returns"), {
    date: new Date().toISOString(),
    confirmed: false,
    photo: "",
    id_loan: loanId,
    id_admin: adminId,
  });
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

  const batch = writeBatch(db);
  batch.update(doc(db, "returns", returnRecord.id), { confirmed: true });
  batch.update(itemRef, { state: "AVAILABLE" });
  await batch.commit();
}
