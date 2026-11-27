import type { LoanWithItem } from "../types/loan";
import { GRACE_DAYS } from "../services/loansService";
import { startOfDay } from "./dates";

export type LoanStatus = "ACTIVE" | "DUE_TODAY" | "LATE" | "OVERDUE" | "RETURNED" | "RETURN_AWAITING_PHOTO" | "RETURN_PENDING_CONFIRMATION";

const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

function plural(n: number): string {
  return n === 1 ? "1 día" : `${n} días`;
}

// Activo = todavía no tiene devolución
export function isLoanActive(loan: LoanWithItem): boolean {
  return !loan.returned;
}

export function getLoanStatus(
  loan: LoanWithItem,
  now: Date = new Date()
): { status: LoanStatus; detail: string } {
  if (loan.returned) {
    if (loan.return_status === "AWAITING_PHOTO") {
      return { status: "RETURN_AWAITING_PHOTO", detail: "Añade la foto para completar la devolución" };
    }
    if (loan.return_status === "PENDING_CONFIRMATION") {
      return { status: "RETURN_PENDING_CONFIRMATION", detail: "Pendiente de confirmación del administrador" };
    }
    return { status: "RETURNED", detail: "Devuelto" };
  }

  const diff = daysBetween(now, loan.limit_date.toDate());

  if (diff > 1) return { status: "ACTIVE", detail: `Quedan ${plural(diff)}` };
  if (diff === 1) return { status: "ACTIVE", detail: "Vence mañana" };
  if (diff === 0) return { status: "DUE_TODAY", detail: "Vence hoy" };

  // Fuera de plazo: aplican los días de margen antes de la penalización
  const remainingGrace = GRACE_DAYS + diff; // diff es negativo
  if (remainingGrace > 0) {
    return {
      status: "LATE",
      detail: `Fuera de plazo: te quedan ${plural(remainingGrace)} de margen`,
    };
  }
  if (remainingGrace === 0) {
    return { status: "LATE", detail: "Fuera de plazo: hoy es tu último día de margen" };
  }
  return { status: "OVERDUE", detail: "Margen agotado: devuélvelo cuanto antes" };
}
