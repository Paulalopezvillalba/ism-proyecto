import type { LoanWithItem } from "../types/loan";
import { getLoanReturnDeadline } from "../services/loansService";
import { formatDate, startOfDay } from "./dates";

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
      const deadline = loan.return_deadline?.toDate();
      return {
        status: "RETURN_PENDING_CONFIRMATION",
        detail: deadline
          ? `Pendiente de confirmación. Entrégalo en el local hasta el ${formatDate(deadline)} inclusive.`
          : "Pendiente de confirmación del administrador",
      };
    }
    return { status: "RETURNED", detail: "Devuelto" };
  }

  const diff = daysBetween(now, loan.limit_date.toDate());

  if (diff > 1) return { status: "ACTIVE", detail: `Quedan ${plural(diff)}` };
  if (diff === 1) return { status: "ACTIVE", detail: "Vence mañana" };
  if (diff === 0) return { status: "DUE_TODAY", detail: "Vence hoy" };

  const graceDeadline = startOfDay(getLoanReturnDeadline(loan.limit_date.toDate()));
  const graceDaysRemaining = daysBetween(now, graceDeadline);
  if (graceDaysRemaining > 0) {
    return {
      status: "LATE",
      detail: `El plazo venció: puedes devolverlo hasta el ${formatDate(graceDeadline)} inclusive`,
    };
  }
  if (graceDaysRemaining === 0) {
    return { status: "LATE", detail: "Hoy es el último día laborable para devolverlo" };
  }
  return { status: "OVERDUE", detail: "Margen agotado: devuélvelo cuanto antes" };
}
