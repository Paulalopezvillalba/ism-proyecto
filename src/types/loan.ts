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
}

export interface LoanWithItem extends Loan {
  item: Item | null;
  // Un préstamo está activo hasta que existe su devolución (colección "returns").
  // De momento esa parte no está conectada, así que siempre es false.
  returned: boolean;
}