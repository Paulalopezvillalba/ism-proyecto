import {
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";

import { db } from "../../firebase";
import type { Loan } from "../types/loan";
import type { User } from "../types/user";
import type { Notification } from "../types/notification";
import { getReturnsOverview } from "./returnsService";

const HOURS_BEFORE_DUE_REMINDER = 24;
const PENALTY_GRACE_DAYS = 3;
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

function formatRemainingHours(hours: number): string {
  if (hours < 1) return "menos de una hora";

  if (hours < 24) {
    const roundedHours = Math.ceil(hours);

    return `${roundedHours} ${
      roundedHours === 1 ? "hora" : "horas"
    }`;
  }

  const days = Math.ceil(hours / 24);

  return `${days} ${days === 1 ? "día" : "días"}`;
}

function sortNotifications(
  notifications: Notification[]
): Notification[] {
  const weight = {
    URGENT: 0,
    WARNING: 1,
    INFO: 2,
  };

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
 * No consulta "returns", porque las reglas Firebase permiten leer esa
 * colección únicamente a administradores. El alumno solo lee sus préstamos
 * y su perfil, que sí están autorizados por las reglas actuales.
 */
export async function getUserNotifications(
  userId: string,
  user: User | null
): Promise<Notification[]> {
  const notifications: Notification[] = [];

  const loansSnap = await getDocs(
    query(collection(db, "loans"), where("id_user", "==", userId))
  );

  const loans = loansSnap.docs
    .map(
      (document) =>
        ({
          ...(document.data() as Omit<Loan, "id">),
          id: document.id,
        }) as Loan
    )
    .filter(hasValidLoanData);

  const now = new Date();

  loans.forEach((loan) => {
    const limitDate = toDate(loan.limit_date);

    if (!limitDate) return;

    const hoursUntilDeadline =
      (limitDate.getTime() - now.getTime()) / HOUR_IN_MS;

    // RF-31: el préstamo vence dentro de las próximas 24 horas.
    if (
      hoursUntilDeadline >= 0 &&
      hoursUntilDeadline <= HOURS_BEFORE_DUE_REMINDER
    ) {
      notifications.push({
        id: `due-reminder-${loan.id}`,
        title: "Préstamo próximo a vencer",
        message: `Tu préstamo vence el ${formatDate(
          loan.limit_date
        )}. Quedan ${formatRemainingHours(
          hoursUntilDeadline
        )} para devolverlo.`,
        priority: "WARNING",
        target: "Loans",
      });

      return;
    }

    if (hoursUntilDeadline >= 0) return;

    const daysLate = Math.ceil(
      Math.abs(hoursUntilDeadline) / 24
    );

    // RF-32: vencido, pero todavía dentro del margen de tres días.
    if (daysLate < PENALTY_GRACE_DAYS) {
      const daysRemaining = PENALTY_GRACE_DAYS - daysLate;

      notifications.push({
        id: `overdue-grace-${loan.id}`,
        title: "Préstamo vencido",
        message: `El plazo venció el ${formatDate(
          loan.limit_date
        )}. Si no se devuelve en ${daysRemaining} ${
          daysRemaining === 1 ? "día" : "días"
        }, se aplicará una penalización.`,
        priority: "URGENT",
        target: "Loans",
      });

      return;
    }

    // RF-32 y RF-33: ya se superó el periodo de gracia.
    notifications.push({
      id: `penalty-due-${loan.id}`,
      title: "Penalización por retraso",
      message: `El préstamo venció el ${formatDate(
        loan.limit_date
      )} y han pasado más de ${PENALTY_GRACE_DAYS} días. Debe aplicarse una penalización.`,
      priority: "URGENT",
      target: "Profile",
    });
  });

  // RF-34 y RF-35: estado actual del perfil.
  if (user?.blocked) {
    notifications.push({
      id: "account-blocked",
      title: "Cuenta bloqueada",
      message:
        "Tu cuenta está bloqueada por acumular tres o más penalizaciones. No puedes solicitar nuevos préstamos.",
      priority: "URGENT",
      target: "Profile",
    });
  }

  if (user && user.punishment > 0) {
    notifications.push({
      id: "current-punishments",
      title: "Penalizaciones registradas",
      message: `Tienes ${user.punishment} ${
        user.punishment === 1 ? "penalización" : "penalizaciones"
      }. Con 3 penalizaciones la cuenta queda bloqueada automáticamente.`,
      priority: user.punishment >= 2 ? "URGENT" : "WARNING",
      target: "Profile",
    });
  }

  return sortNotifications(notifications);
}

/**
 * Alertas del administrador.
 *
 * Esta función sí usa devoluciones mediante getReturnsOverview, porque las
 * reglas Firestore permiten leer "returns" a un administrador.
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

    if (hoursUntilDeadline < 0) {
      const daysLate = Math.ceil(
        Math.abs(hoursUntilDeadline) / 24
      );

      notifications.push({
        id: `admin-overdue-${entry.loan.id}`,
        title: "Préstamo vencido",
        message: `«${entry.item.name}» debía devolverse el ${formatDate(
          entry.loan.limit_date
        )}. Usuario: ${entry.userEmail}. Retraso: ${daysLate} ${
          daysLate === 1 ? "día" : "días"
        }.`,
        priority: "URGENT",
        target: "Returns",
      });

      return;
    }

    if (hoursUntilDeadline <= HOURS_BEFORE_DUE_REMINDER) {
      notifications.push({
        id: `admin-due-reminder-${entry.loan.id}`,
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
      title: "Devolución pendiente de confirmar",
      message: `Confirma la devolución de «${entry.item.name}» realizada por ${entry.userEmail}.`,
      priority: "WARNING",
      target: "Returns",
    });
  });

  return sortNotifications(notifications);
}