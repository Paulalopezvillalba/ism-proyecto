import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { onAuthStateChanged, User as FirebaseUser } from "firebase/auth";
import { auth } from "../../firebase";
import { findAccount } from "../services/accountService";
import type { Account } from "../services/accountService";
import type { User } from "../types/user";
import type { Admin } from "../types/admin";

export type Role = "user" | "admin" | null;

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  role: Role;
  userData: User | null;
  adminData: Admin | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  firebaseUser: null,
  role: null,
  userData: null,
  adminData: null,
  loading: true,
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [userData, setUserData] = useState<User | null>(null);
  const [adminData, setAdminData] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(true);

  const applyAccount = useCallback((account: Account | null, uid: string) => {
    if (account?.collection === "admins") {
      setAdminData({
        ...account.data,
        departments: account.data.departments ?? [],
      });
      setUserData(null);
      setRole("admin");
    } else if (account?.collection === "users") {
      setUserData(account.data);
      setAdminData(null);
      setRole("user");
    } else {
      console.warn("Usuario autenticado sin perfil en users ni admins:", uid);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setRole(null);
      setUserData(null);
      setAdminData(null);

      if (fbUser && fbUser.emailVerified) {
        try {
          applyAccount(await findAccount(fbUser), fbUser.uid);
        } catch (e) {
          console.warn("Error cargando perfil:", e);
        }
      }

      setLoading(false);
    });

    return unsubscribe;
  }, [applyAccount]);

  const refreshProfile = useCallback(async () => {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) return;

    try {
      applyAccount(await findAccount(current), current.uid);
    } catch (e) {
      console.warn("Error actualizando el perfil:", e);
    }
  }, [applyAccount]);

  return (
    <AuthContext.Provider
      value={{ firebaseUser, role, userData, adminData, loading, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);