import React, { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, User as FirebaseUser } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../../firebase";
import type { User } from "../types/user";
import type { Admin } from "../types/admin";

export type Role = "user" | "admin" | null;

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  role: Role;
  userData: User | null;
  adminData: Admin | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  firebaseUser: null,
  role: null,
  userData: null,
  adminData: null,
  loading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [userData, setUserData] = useState<User | null>(null);
  const [adminData, setAdminData] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setRole(null);
      setUserData(null);
      setAdminData(null);

      if (fbUser && fbUser.emailVerified) {
        try {
          // 1. ¿Es administrador?
          const adminSnap = await getDoc(doc(db, "admins", fbUser.uid));
          if (adminSnap.exists()) {
            const data = adminSnap.data() as Partial<Admin>;
            setAdminData({
              id: adminSnap.id,
              name: data.name ?? "",
              lastname: data.lastname ?? "",
              email: data.email ?? fbUser.email ?? "",
              departments: data.departments ?? [],
            });
            setRole("admin");
          } else {
            // 2. Si no, usuario normal
            const userSnap = await getDoc(doc(db, "users", fbUser.uid));
            if (userSnap.exists()) {
              setUserData({
                ...(userSnap.data() as Omit<User, "id">),
                id: userSnap.id,
              });
              setRole("user");
            }
          }
        } catch (e) {
          console.warn("Error cargando perfil:", e);
        }
      }

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  return (
    <AuthContext.Provider
      value={{ firebaseUser, role, userData, adminData, loading }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);