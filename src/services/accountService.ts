import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from "firebase/firestore";
import type { User as FirebaseUser } from "firebase/auth";
import { db } from "../../firebase";
import type { Admin } from "../types/admin";
import type { User } from "../types/user";

export type Account =
  | { collection: "users"; data: User }
  | { collection: "admins"; data: Admin };

/** Resolves the signed-in account from its Firestore collection membership. */
export async function findAccount(firebaseUser: FirebaseUser): Promise<Account | null> {
  const email = firebaseUser.email?.trim().toLowerCase();
  if (!email) return null;

  const userByUid = await getDoc(doc(db, "users", firebaseUser.uid));
  const [userByEmail, adminByEmail] = await Promise.all([
    getDocs(query(collection(db, "users"), where("email", "==", email), limit(1))),
    getDocs(query(collection(db, "admins"), where("email", "==", email), limit(1))),
  ]);

  const userDoc = userByUid.exists() ? userByUid : userByEmail.docs[0];
  const adminDoc = adminByEmail.docs[0];

  // Ambiguous membership should never grant access to either account area.
  if (userDoc && adminDoc) {
    throw new Error("ACCOUNT_IN_MULTIPLE_COLLECTIONS");
  }

  if (userDoc) {
    return {
      collection: "users",
      data: { ...(userDoc.data() as Omit<User, "id">), id: userDoc.id },
    };
  }

  if (adminDoc) {
    return {
      collection: "admins",
      data: { ...(adminDoc.data() as Omit<Admin, "id">), id: adminDoc.id },
    };
  }

  return null;
}
