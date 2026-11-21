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

function isPermissionDenied(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "permission-denied"
  );
}

/** Resolves the signed-in account from its Firestore collection membership. */
export async function findAccount(firebaseUser: FirebaseUser): Promise<Account | null> {
  const [userResult, adminResult] = await Promise.allSettled([
    getDoc(doc(db, "users", firebaseUser.uid)),
    getDoc(doc(db, "admins", firebaseUser.uid)),
  ]);

  const errors = [userResult, adminResult]
    .filter((result) => result.status === "rejected")
    .map((result) => result.reason);
  const unexpectedError = errors.find((error) => !isPermissionDenied(error));
  if (unexpectedError) throw unexpectedError;

  const userDoc =
    userResult.status === "fulfilled" && userResult.value.exists()
      ? userResult.value
      : null;
  const adminDoc =
    adminResult.status === "fulfilled" && adminResult.value.exists()
      ? adminResult.value
      : null;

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

  const permissionError = errors.find(isPermissionDenied);
  if (permissionError) throw permissionError;

  return null;
}
