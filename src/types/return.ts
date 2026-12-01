export interface Return {
  id: string;
  confirmed: boolean;
  date: string | Date | import("firebase/firestore").Timestamp;
  photos: string[];
  id_loan: string;
  id_item: string;
  id_admin: string | null;
}
