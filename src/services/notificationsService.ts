import { collection, getDocs, query, where } from "firebase/firestore";

import { db } from "../../firebase";
import type { Loan } from "../types/loan";
import type { User } from "../types/user";
import type { Notification } from "../types/notification";
import { applyExpiredLoanPenalties, getReturnsOverview } from "./returnsService";
import { getLoanReturnDeadline } from "./loansService";

const HOURS_BEFORE_DUE_REMINDER = 24;
const HOUR_IN_MS = 60 * 60 * 1000;

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;

  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof (value as { toDate?: unknown }).toDate === "function"
  ) {
    const date = (value as { toDate: () => Date }).toDate();
    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
}

function formatDate(value: unknown): string {
  const date = toDate(value);
  if (!date) return "fecha no disponible";

  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

function formatRemainingHours(hours: number): string {
  if (hours < 1) return "menos de una hora";

  if (hours < 24) {
    return plural(Math.ceil(hours), "hora", "horas");
  }

  return plural(Math.ceil(hours / 24), "día", "días");
}

function sortNotifications(notifications: Notification[]): Notification[] {
  const weight = { URGENT: 0, WARNING: 1, INFO: 2 };

  return [...notifications].sort(
    (a, b) => weight[a.priority] - weight[b.priority]
  );
}

function hasValidLoanData(loan: Loan): boolean {
  return (
    typeof loan.id === "string" &&
    typeof loan.id_item === "string" &&
    typeof loan.id_user === "string" &&
    !!toDate(loan.limit_date)
  );
}

/**
 * Alertas del alumno.
 *
 * No consulta "returns", porque las reglas de Firestore solo permiten leer esa
 * colección a administradores. El alumno solo lee sus préstamos y su perfil.
 * Los préstamos ya devueltos (actived === false) no generan avisos.
 */
export async function getUserNotifications(
  userId: string,
  user: User | null
): Promise<Notification[]> {
  const notifications: Notification[] = [];

  const loansSnap = await getDocs(
    query(collection(db, "loans"), where("id_user", "==", userId))
  );

  const userLoans = loansSnap.docs
    .map(
      (document) =>
        ({
          ...(document.data() as Omit<Loan, "id">),
          id: document.id,
        }) as Loan
    )
    .filter(hasValidLoanData);

  await applyExpiredLoanPenalties(userLoans);
  const loans = userLoans.filter((loan) => loan.actived !== false);

  const now = new Date();

  loans.forEach((loan) => {
    const limitDate = toDate(loan.limit_date);
    if (!limitDate) return;

    const hoursUntilDeadline =
      (limitDate.getTime() - now.getTime()) / HOUR_IN_MS;

    // RF-31: vence en las próximas 24 horas
    if (
      hoursUntilDeadline >= 0 &&
      hoursUntilDeadline <= HOURS_BEFORE_DUE_REMINDER
    ) {
      notifications.push({
        id: `due-reminder-${loan.id}`,
        kind: "DUE_SOON",
        title: "Préstamo próximo a vencer",
        message: `Tu préstamo vence el ${formatDate(
          loan.limit_date
        )}. Quedan ${formatRemainingHours(hoursUntilDeadline)} para devolverlo.`,
        priority: "WARNING",
        target: "Loans",
      });
      return;
    }

    if (hoursUntilDeadline >= 0) return;

    const returnDeadline = getLoanReturnDeadline(limitDate);
    if (now <= returnDeadline) {

      notifications.push({
        id: `overdue-grace-${loan.id}`,
        kind: "OVERDUE",
        title: "Préstamo vencido",
        message: `El plazo venció el ${formatDate(
          loan.limit_date
        )}. Puedes devolverlo hasta el ${formatDate(returnDeadline)} inclusive.`,
        priority: "URGENT",
        target: "Loans",
      });
      return;
    }

    // El margen de tres días laborables ya ha terminado.
    notifications.push({
      id: `penalty-due-${loan.id}`,
      kind: "PENALTY",
      title: "Margen de devolución agotado",
      message: `El préstamo venció el ${formatDate(
        loan.limit_date
      )}; el margen terminó el ${formatDate(returnDeadline)}. Devuélvelo cuanto antes.`,
      priority: "URGENT",
      target: "Profile",
    });
  });

  // RF-34 y RF-35: estado actual del perfil
  if (user?.blocked) {
    notifications.push({
      id: "account-blocked",
      kind: "BLOCKED",
      title: "Cuenta bloqueada",
      message:
        "Tu cuenta está bloqueada por acumular tres o más penalizaciones. No puedes solicitar nuevos préstamos.",
      priority: "URGENT",
      target: "Profile",
    });
  }

  if (user && user.punishment > 0) {
    notifications.push({
      id: `punishments-${user.punishment}`, // cambia si cambia el número
      kind: "PENALTY",
      title: "Penalizaciones registradas",
      message: `Tienes ${plural(
        user.punishment,
        "penalización",
        "penalizaciones"
      )}. Con 3 penalizaciones la cuenta queda bloqueada automáticamente.`,
      priority: user.punishment >= 2 ? "URGENT" : "WARNING",
      target: "Profile",
    });
  }

  return sortNotifications(notifications);
}

/**
 * Alertas del administrador.
 * Usa getReturnsOverview, porque las reglas permiten a un admin leer "returns".
 */
export async function getAdminNotifications(
  adminId: string
): Promise<Notification[]> {
  const overview = await getReturnsOverview(adminId);
  const notifications: Notification[] = [];
  const now = new Date();

  overview.loansToReturn.forEach((entry) => {
    const limitDate = toDate(entry.loan.limit_date);
    if (!limitDate) return;

    const hoursUntilDeadline =
      (limitDate.getTime() - now.getTime()) / HOUR_IN_MS;
    const returnDeadline = getLoanReturnDeadline(limitDate);

    if (now > returnDeadline) {
      const daysLate = Math.ceil((now.getTime() - returnDeadline.getTime()) / (24 * HOUR_IN_MS));

      notifications.push({
        id: `admin-overdue-${entry.loan.id}`,
        kind: "OVERDUE",
        title: "Préstamo vencido",
        message: `«${entry.item.name}» debía devolverse el ${formatDate(
          entry.loan.limit_date
        )}. El margen sin penalización acabó el ${formatDate(returnDeadline)}. Usuario: ${entry.userEmail}. Retraso: ${plural(
          daysLate,
          "día",
          "días"
        )}.`,
        priority: "URGENT",
        target: "Returns",
      });
      return;
    }

    if (hoursUntilDeadline >= 0 && hoursUntilDeadline <= HOURS_BEFORE_DUE_REMINDER) {
      notifications.push({
        id: `admin-due-reminder-${entry.loan.id}`,
        kind: "DUE_SOON",
        title: "Préstamo próximo a vencer",
        message: `«${entry.item.name}» vence el ${formatDate(
          entry.loan.limit_date
        )}. Usuario: ${entry.userEmail}.`,
        priority: "WARNING",
        target: "Returns",
      });
    }
  });

  overview.returnsToConfirm.forEach((entry) => {
    notifications.push({
      id: `confirm-return-${entry.returnRecord.id}`,
      kind: "RETURN_TO_CONFIRM",
      title: "Devolución pendiente de confirmar",
      message: `Confirma la devolución de «${entry.item.name}» realizada por ${entry.userEmail}.`,
      priority: "WARNING",
      target: "Returns",
    });
  });

  return sortNotifications(notifications);
}
