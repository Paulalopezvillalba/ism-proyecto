import type { Timestamp } from "firebase/firestore";
import type { Item } from "./item";

// Documento de la colección "loans"
export interface Loan {
  id: string;
  id_item: string;
  id_user: string;
  start_date: Timestamp;
  limit_date: Timestamp;
  actived: boolean;
  return_id?: string;
  return_status?: "AWAITING_PHOTO" | "PENDING_CONFIRMATION" | "CONFIRMED";
}

export interface LoanWithItem extends Loan {
  item: Item | null;
  // Indica si el usuario ya ha solicitado la devolución del préstamo.
  returned: boolean;
}
