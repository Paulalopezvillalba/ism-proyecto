import { useEffect, useRef, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../firebase";
import { getItemById } from "../services/itemsService";
import type { Item } from "../types/item";
import type { Loan, LoanWithItem } from "../types/loan";

export function useUserLoans(userId: string | undefined) {
  const [loans, setLoans] = useState<LoanWithItem[]>([]);
  const [loading, setLoading] = useState(!!userId);
  const [error, setError] = useState(false);
  const itemsCache = useRef(new Map<string, Item | null>());

  useEffect(() => {
    if (!userId) {
      setLoans([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(false);
    console.log("[useUserLoans] escuchando préstamos de:", userId);
    let cancelled = false;
    let latest = 0;

    const q = query(collection(db, "loans"), where("id_user", "==", userId));

    const unsubscribe = onSnapshot(
      q,
      async (snap) => {
        const mySeq = ++latest;
        console.log("[useUserLoans] docs recibidos:", snap.size);
        const raw = snap.docs.map(
          (d) => ({ ...(d.data() as Omit<Loan, "id">), id: d.id }) as Loan
        );

        // Cargar los artículos que aún no tenemos en caché
        const missing = Array.from(new Set(raw.map((l) => l.id_item))).filter(
          (id) => !itemsCache.current.has(id)
        );
        await Promise.all(
          missing.map(async (id) => {
            try {
              itemsCache.current.set(id, await getItemById(id));
            } catch (e) {
              console.warn("Error cargando artículo del préstamo:", e);
            }
          })
        );

        if (cancelled || mySeq !== latest) return;

        setLoans(
          raw
            .map((l) => ({
              ...l,
              item: itemsCache.current.get(l.id_item) ?? null,
              // TODO (devoluciones de Paula): aquí será true cuando exista
              // una devolución asociada a este préstamo (l.id) en "returns"
              returned: false,
            }))
            .sort((a, b) => b.start_date.toMillis() - a.start_date.toMillis())
        );
        setLoading(false);
      },
      (err) => {
        console.warn("Error escuchando préstamos:", err);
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
  }, [userId]);

  return { loans, loading, error };
}