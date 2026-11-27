export interface Return {
  id: string;
  date: string;
  confirmed: boolean;
  photo: string;
  id_loan: string;
  id_item?: string;
  id_user?: string;
  department?: import("./item").ItemDepartment;
  id_admin: string | null;
  confirmed_at?: string;
  photo_uploaded_at?: string;
  status?: "AWAITING_PHOTO" | "PENDING_CONFIRMATION" | "CONFIRMED";
}
