import React, { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, User as FirebaseUser } from "firebase/auth";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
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
    let unsubProfile: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      // Limpiar el listener anterior si cambia la sesión
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = undefined;
      }

      setFirebaseUser(fbUser);
      setRole(null);
      setUserData(null);
      setAdminData(null);

      if (!fbUser || !fbUser.emailVerified) {
        setLoading(false);
        return;
      }

      try {
        // 1. ¿Es administrador? Solo el primer getDoc es one-shot
        const adminSnap = await getDoc(doc(db, "admins", fbUser.uid));

        if (adminSnap.exists()) {
          // 2a. Listener en tiempo real para admin
          unsubProfile = onSnapshot(
            doc(db, "admins", fbUser.uid),
            (snap) => {
              if (snap.exists()) {
                const data = snap.data() as Partial<Admin>;
                setAdminData({
                  id: snap.id,
                  name: data.name ?? "",
                  lastname: data.lastname ?? "",
                  email: data.email ?? fbUser.email ?? "",
                  departments: data.departments ?? [],
                });
                setRole("admin");
              }
              setLoading(false);
            },
            (err) => {
              console.warn("Error en snapshot de admin:", err);
              setLoading(false);
            }
          );
        } else {
          // 2b. Listener en tiempo real para usuario
          unsubProfile = onSnapshot(
            doc(db, "users", fbUser.uid),
            (snap) => {
              if (snap.exists()) {
                setUserData({
                  ...(snap.data() as Omit<User, "id">),
                  id: snap.id,
                });
                setRole("user");
              }
              setLoading(false);
            },
            (err) => {
              console.warn("Error en snapshot de usuario:", err);
              setLoading(false);
            }
          );
        }
      } catch (e) {
        console.warn("Error cargando perfil:", e);
        setLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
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