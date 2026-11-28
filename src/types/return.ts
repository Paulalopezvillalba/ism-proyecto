export interface Return {
  id: string;
  date: string | Date | import("firebase/firestore").Timestamp;
  confirmed: boolean;
  photo?: string;
  photos?: string[];
  id_loan: string;
  id_item?: string;
  id_user?: string;
  department?: import("./item").ItemDepartment;
  id_admin: string | null;
  confirmed_at?: string | Date | import("firebase/firestore").Timestamp;
  photo_uploaded_at?: string | Date | import("firebase/firestore").Timestamp;
  confirmation_deadline?: import("firebase/firestore").Timestamp | string | Date;
  penalty_applied?: boolean;
  previous_photos?: string[];
  status?: "AWAITING_PHOTO" | "PENDING_CONFIRMATION" | "CONFIRMED";
}
