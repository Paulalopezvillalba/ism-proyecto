import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../firebase";
import {
  getAdminNotifications,
  getUserNotifications,
} from "../services/notificationsService";
import { loadReadIds, saveReadIds } from "../services/notificationReadStore";
import type {
  Notification,
  NotificationWithRead,
} from "../types/notification";
import type { User } from "../types/user";
import { highestPriority } from "../utils/notifications";

const MIN_RELOAD_MS = 30000;

export function useNotifications(
  userId: string | undefined,
  isAdmin: boolean,
  user: User | null
) {
  const [items, setItems] = useState<Notification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const seq = useRef(0);
  const lastLoad = useRef(0);
  const readRef = useRef<Set<string>>(new Set());

  // Al cambiar de usuario se empieza de cero
  useEffect(() => {
    seq.current += 1;
    lastLoad.current = 0;
    readRef.current = new Set();
    // Reset the previous account's notifications before loading another one.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems([]);
    setReadIds(new Set());
    setError(false);
    setLoading(false);
  }, [userId]);

  const reload = useCallback(
    async (force = false) => {
      if (!userId) return;
      if (!force && Date.now() - lastLoad.current < MIN_RELOAD_MS) return;

      const mySeq = ++seq.current;
      setLoading(true);

      try {
        const [data, stored] = await Promise.all([
          isAdmin
            ? getAdminNotifications(userId)
            : getUserNotifications(userId, user),
          loadReadIds(userId),
        ]);

        if (mySeq !== seq.current) return;

        // Olvidamos las "leídas" de avisos que ya no existen
        const currentIds = new Set(data.map((n) => n.id));
        const pruned = new Set(Array.from(stored).filter((id) => currentIds.has(id)));
        if (pruned.size !== stored.size) void saveReadIds(userId, pruned);

        readRef.current = pruned;
        setReadIds(pruned);
        setItems(data);
        setError(false);
        lastLoad.current = Date.now();
      } catch (e) {
        if (mySeq !== seq.current) return;
        console.warn("Error cargando notificaciones:", e);
        setError(true);
      } finally {
        if (mySeq === seq.current) setLoading(false);
      }
    },
    [userId, isAdmin, user]
  );

  // La devolución creada tras subir las fotos queda pendiente de confirmación.
  // Escuchar la colección permite avisar al administrador sin esperar a que abra Inicio.
  useEffect(() => {
    if (!isAdmin || !userId) return;
    let firstSnapshot = true;
    const unsubscribe = onSnapshot(
      query(collection(db, "returns"), where("confirmed", "==", false)),
      (snapshot) => {
        if (firstSnapshot) {
          firstSnapshot = false;
          return;
        }
        const hasCompletedReturn = snapshot.docChanges().some((change) =>
          change.type === "modified"
            ? change.doc.data().status !== "AWAITING_PHOTO"
            : change.type === "added" && change.doc.data().status !== "AWAITING_PHOTO"
        );
        if (hasCompletedReturn) void reload(true);
      },
      (error) => console.warn("Error escuchando devoluciones para notificaciones:", error)
    );
    return unsubscribe;
  }, [isAdmin, userId, reload]);

  // Recheck return deadlines while the app is open. User and admin sweeps are idempotent.
  useEffect(() => {
    if (!userId) return;
    const timer = setInterval(() => void reload(true), 60_000);
    return () => clearInterval(timer);
  }, [userId, reload]);

  const persist = useCallback(
    (next: Set<string>) => {
      readRef.current = next;
      setReadIds(next);
      if (userId) void saveReadIds(userId, next);
    },
    [userId]
  );

  const markAsRead = useCallback(
    (id: string) => {
      if (readRef.current.has(id)) return;
      const next = new Set(readRef.current);
      next.add(id);
      persist(next);
    },
    [persist]
  );

  const markAsUnread = useCallback(
    (id: string) => {
      if (!readRef.current.has(id)) return;
      const next = new Set(readRef.current);
      next.delete(id);
      persist(next);
    },
    [persist]
  );

  const markAllAsRead = useCallback(() => {
    const next = new Set(readRef.current);
    items.forEach((n) => next.add(n.id));
    persist(next);
  }, [items, persist]);

  const notifications = useMemo<NotificationWithRead[]>(
    () => items.map((n) => ({ ...n, read: readIds.has(n.id) })),
    [items, readIds]
  );

  const unread = useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications]
  );

  return {
    notifications,
    unreadCount: unread.length,
    topPriority: highestPriority(unread),
    loading,
    error,
    reload,
    markAsRead,
    markAsUnread,
    markAllAsRead,
  };
}
