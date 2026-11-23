import {
  addDoc, collection, doc, getDoc, getDocs, query, where,
} from "firebase/firestore";
import { db } from "../../firebase";
import type { Admin } from "../types/admin";
import type { Loan } from "../types/loan";
import type { Item } from "../types/item";
import type { Return } from "../types/return";

export interface ReturnCandidate {
  loan: Loan;
  item: Item;
}

export async function getReturnCandidates(adminId: string): Promise<ReturnCandidate[]> {
  const adminSnap = await getDoc(doc(db, "admins", adminId));
  if (!adminSnap.exists()) throw new Error("Solo los administradores pueden gestionar devoluciones.");
  const departments = (adminSnap.data() as Admin).departments ?? [];
  if (!departments.length) return [];

  const [loansSnap, returnsSnap] = await Promise.all([
    getDocs(collection(db, "loans")),
    getDocs(collection(db, "returns")),
  ]);
  const returnedLoanIds = new Set(returnsSnap.docs.map((d) => (d.data() as Return).id_loan));
  const loans = loansSnap.docs
    .filter((d) => !returnedLoanIds.has(d.id))
    .map((d) => ({ ...(d.data() as Omit<Loan, "id">), id: d.id }));

  const candidates = await Promise.all(loans.map(async (loan) => {
    const itemSnap = await getDoc(doc(db, "items", loan.id_item));
    if (!itemSnap.exists()) return null;
    const item = { ...(itemSnap.data() as Omit<Item, "id">), id: itemSnap.id };
    return departments.includes(item.department) ? { loan, item } : null;
  }));
  return candidates.filter((candidate): candidate is ReturnCandidate => candidate !== null);
}

export async function createReturn(loanId: string, adminId: string): Promise<void> {
  const adminSnap = await getDoc(doc(db, "admins", adminId));
  if (!adminSnap.exists()) throw new Error("Solo los administradores pueden crear devoluciones.");
  const departments = (adminSnap.data() as Admin).departments ?? [];
  const loanSnap = await getDoc(doc(db, "loans", loanId));
  if (!loanSnap.exists()) throw new Error("El préstamo ya no existe.");
  const loan = loanSnap.data() as Loan;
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
