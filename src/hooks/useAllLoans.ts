import { useEffect, useRef, useState } from "react";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";
import { db } from "../../firebase";
import { getItemById } from "../services/itemsService";
import type { Item } from "../types/item";
import type { Loan, LoanWithItem } from "../types/loan";

export type AdminLoan = LoanWithItem & { userName: string };

function hasValidLoanReferences(loan: Loan): boolean {
  const hasItemId =
    typeof loan.id_item === "string" && loan.id_item.trim().length > 0;

  const hasUserId =
    typeof loan.id_user === "string" && loan.id_user.trim().length > 0;

  if (!hasItemId || !hasUserId) {
    console.warn(
      `Préstamo ${loan.id} ignorado: faltan id_item o id_user.`,
      {
        id_item: loan.id_item,
        id_user: loan.id_user,
      }
    );
    return false;
  }

  return true;
}

export function useAllLoans() {
  const [loans, setLoans] = useState<AdminLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const itemsCache = useRef(new Map<string, Item | null>());
  const usersCache = useRef(new Map<string, string>());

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
          (d) =>
            ({
              ...(d.data() as Omit<Loan, "id">),
              id: d.id,
            }) as Loan
        );

        // No intentar leer items/users si el préstamo está incompleto.
        const validLoans = raw.filter(hasValidLoanReferences);

        const missingItems = Array.from(
          new Set(validLoans.map((loan) => loan.id_item))
        ).filter((id) => !itemsCache.current.has(id));

        const missingUsers = Array.from(
          new Set(validLoans.map((loan) => loan.id_user))
        ).filter((id) => !usersCache.current.has(id));

        await Promise.all([
          ...missingItems.map(async (id) => {
            try {
              const item = await getItemById(id);
              itemsCache.current.set(id, item);
            } catch (e) {
              console.warn(
                `Error cargando artículo del préstamo (item ${id}):`,
                e
              );
              itemsCache.current.set(id, null);
            }
          }),

          ...missingUsers.map(async (id) => {
            try {
              const userSnap = await getDoc(doc(db, "users", id));

              if (!userSnap.exists()) {
                usersCache.current.set(id, "Usuario eliminado");
                return;
              }

              const data = userSnap.data();
              const fullName =
                `${data?.name ?? ""} ${data?.lastname ?? ""}`.trim();

              usersCache.current.set(
                id,
                fullName || "Usuario sin nombre"
              );
            } catch (e) {
              console.warn(
                `Error cargando usuario del préstamo (usuario ${id}):`,
                e
              );
              usersCache.current.set(id, "Usuario");
            }
          }),
        ]);

        if (cancelled || mySeq !== latest) return;

        setLoans(
          validLoans
            .map((loan) => ({
              ...loan,
              item: itemsCache.current.get(loan.id_item) ?? null,
              userName: usersCache.current.get(loan.id_user) ?? "Usuario",
              returned: loan.actived === false
            }))
            .sort(
              (a, b) =>
                b.start_date.toMillis() - a.start_date.toMillis()
            )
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