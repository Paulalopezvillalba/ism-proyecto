export type NotificationPriority = "INFO" | "WARNING" | "URGENT";

export type NotificationTarget = "Loans" | "Returns" | "Profile";

export interface Notification {
  id: string;
  title: string;
  message: string;
  priority: NotificationPriority;
  target?: NotificationTarget;
}