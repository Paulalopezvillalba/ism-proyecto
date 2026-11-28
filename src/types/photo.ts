import type { Timestamp } from "firebase/firestore";

/** One photos document per item, retaining only the latest two return photo sets. */
export interface ItemPhotoHistory {
  id_item: string;
  returns: {
    return_id: string;
    date: Timestamp;
    photos: string[];
  }[];
}
