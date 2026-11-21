import React, { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signOut, User as FirebaseUser } from "firebase/auth";
import { auth } from "../../firebase";
import type { User } from "../types/user";
import type { Admin } from "../types/admin";
import { findAccount } from "../services/accountService";

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  userData: User | null;
  adminData: Admin | null;
  accountCollection: "users" | "admins" | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  firebaseUser: null,
  userData: null,
  adminData: null,
  accountCollection: null,
  loading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userData, setUserData] = useState<User | null>(null);
  const [adminData, setAdminData] = useState<Admin | null>(null);
  const [accountCollection, setAccountCollection] = useState<"users" | "admins" | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setUserData(null);
      setAdminData(null);
      setAccountCollection(null);

      if (fbUser && fbUser.emailVerified) {
        try {
          const account = await findAccount(fbUser);
          if (!account) {
            await signOut(auth).catch(() => {});
          } else if (account.collection === "users") {
            setUserData(account.data);
            setAccountCollection("users");
          } else {
            setAdminData(account.data);
            setAccountCollection("admins");
          }
        } catch (e) {
          console.warn("Error resolviendo la cuenta de Firestore:", e);
          await signOut(auth).catch(() => {});
        }
      }

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  return (
    <AuthContext.Provider value={{ firebaseUser, userData, adminData, accountCollection, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
