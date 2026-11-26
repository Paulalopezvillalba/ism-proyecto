import { useEffect, useRef, useState } from "react";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";
import { db } from "../../firebase";
import { getItemById } from "../services/itemsService";
import type { Item } from "../types/item";
import type { Loan, LoanWithItem } from "../types/loan";

export type AdminLoan = LoanWithItem & { userName: string };

export function useAllLoans() {
  const [loans, setLoans] = useState<AdminLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const itemsCache = useRef(new Map<string, Item | null>());
  const usersCache = useRef(new Map<string, string>()); // id -> nombre completo

  useEffect(() => {
    setLoading(true);
    setError(false);
    let cancelled = false;
    let latest = 0;

    const unsubscribe = onSnapshot(
      collection(db, "loans"),
      async (snap) => {
        const mySeq = ++latest;
        const raw = snap.docs.map(
          (d) => ({ ...(d.data() as Omit<Loan, "id">), id: d.id }) as Loan
        );

        const missingItems = Array.from(new Set(raw.map((l) => l.id_item))).filter(
          (id) => !itemsCache.current.has(id)
        );
        const missingUsers = Array.from(new Set(raw.map((l) => l.id_user))).filter(
          (id) => !usersCache.current.has(id)
        );

        await Promise.all([
          ...missingItems.map(async (id) => {
            try {
              itemsCache.current.set(id, await getItemById(id));
            } catch (e) {
              console.warn("Error cargando artículo del préstamo:", e);
            }
          }),
          ...missingUsers.map(async (id) => {
            try {
              const snapUser = await getDoc(doc(db, "users", id));
              const data = snapUser.data();
              usersCache.current.set(
                id,
                snapUser.exists()
                  ? `${data?.name ?? ""} ${data?.lastname ?? ""}`.trim() || "Usuario sin nombre"
                  : "Usuario eliminado"
              );
            } catch (e) {
              console.warn("Error cargando usuario del préstamo:", e);
            }
          }),
        ]);

        if (cancelled || mySeq !== latest) return;

        setLoans(
          raw
            .map((l) => ({
              ...l,
              item: itemsCache.current.get(l.id_item) ?? null,
              userName: usersCache.current.get(l.id_user) ?? "Usuario",
              // TODO (devoluciones de Paula): true cuando exista una devolución de este préstamo
              returned: false,
            }))
            .sort((a, b) => b.start_date.toMillis() - a.start_date.toMillis())
        );
        setLoading(false);
      },
      (err) => {
        console.warn("Error escuchando todos los préstamos:", err);
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return { loans, loading, error };
}