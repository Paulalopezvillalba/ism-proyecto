import { Ionicons } from "@expo/vector-icons";
import type {
  NotificationKind,
  NotificationPriority,
  NotificationTarget,
} from "../types/notification";
import { Colors } from "../theme";

type IconName = keyof typeof Ionicons.glyphMap;

export function priorityColor(priority: NotificationPriority): string {
  if (priority === "URGENT") return Colors.error;
  if (priority === "WARNING") return Colors.warning;
  return Colors.primary;
}

export const PRIORITY_LABELS: Record<NotificationPriority, string> = {
  URGENT: "Urgente",
  WARNING: "Atención",
  INFO: "Información",
};

export const KIND_ICONS: Record<NotificationKind, IconName> = {
  DUE_SOON: "time-outline",
  OVERDUE: "alert-circle-outline",
  PENALTY: "flash-outline",
  BLOCKED: "lock-closed-outline",
  RETURN_TO_CONFIRM: "return-down-back-outline",
};

export const TARGET_LABELS: Record<NotificationTarget, string> = {
  Loans: "Ver mis préstamos",
  Returns: "Ir a devoluciones",
  Profile: "Ver mi perfil",
};

const RANK: Record<NotificationPriority, number> = {
  URGENT: 0,
  WARNING: 1,
  INFO: 2,
};

export function highestPriority(
  list: { priority: NotificationPriority }[]
): NotificationPriority | null {
  if (list.length === 0) return null;
  return list.reduce(
    (best, n) => (RANK[n.priority] < RANK[best] ? n.priority : best),
    list[0].priority
  );
}