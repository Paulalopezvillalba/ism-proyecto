export type NotificationPriority = "INFO" | "WARNING" | "URGENT";

export type NotificationTarget = "Loans" | "Returns" | "Profile";

export type NotificationKind =
  | "DUE_SOON"
  | "OVERDUE"
  | "PENALTY"
  | "BLOCKED"
  | "RETURN_TO_CONFIRM";

export interface Notification {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  priority: NotificationPriority;
  target?: NotificationTarget;
}

export interface NotificationWithRead extends Notification {
  read: boolean;
}