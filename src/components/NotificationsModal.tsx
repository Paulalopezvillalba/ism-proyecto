import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NotificationWithRead } from "../types/notification";
import {
  KIND_ICONS,
  PRIORITY_LABELS,
  TARGET_LABELS,
  priorityColor,
} from "../utils/notifications";
import { Colors, Spacing, Typography } from "../theme";

type Tab = "UNREAD" | "READ";

interface Props {
  visible: boolean;
  isAdmin: boolean;
  notifications: NotificationWithRead[];
  loading: boolean;
  error: boolean;
  onClose: () => void;
  onOpen: (notification: NotificationWithRead) => void;
  onToggleRead: (notification: NotificationWithRead) => void;
  onMarkAllRead: () => void;
}

export default function NotificationsModal({
  visible,
  isAdmin,
  notifications,
  loading,
  error,
  onClose,
  onOpen,
  onToggleRead,
  onMarkAllRead,
}: Props) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>("UNREAD");

  useEffect(() => {
    if (visible) setTab("UNREAD");
  }, [visible]);

  const unread = useMemo(() => notifications.filter((n) => !n.read), [notifications]);
  const read = useMemo(() => notifications.filter((n) => n.read), [notifications]);
  const shown = tab === "UNREAD" ? unread : read;

  const subtitle =
    unread.length === 0 ? "Todo leído" : `${unread.length} sin leer`;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.md }]}>
          <View style={styles.handle} />

          {/* CABECERA */}
          <View style={styles.header}>
            <View style={styles.headerTexts}>
              <View style={styles.titleRow}>
                <Text style={styles.title}>Notificaciones</Text>
                {loading && (
                  <ActivityIndicator
                    size="small"
                    color={Colors.primary}
                    style={styles.spinner}
                  />
                )}
              </View>
              <Text style={styles.subtitle}>
                {subtitle} ·{" "}
                {isAdmin ? "préstamos y devoluciones" : "tus préstamos y tu cuenta"}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cerrar notificaciones"
            >
              <Ionicons name="close" size={22} color={Colors.primaryDark} />
            </TouchableOpacity>
          </View>

          {/* PESTAÑAS */}
          <View style={styles.tabs}>
            <TouchableOpacity
              style={[styles.tab, tab === "UNREAD" && styles.tabActive]}
              onPress={() => setTab("UNREAD")}
            >
              <Text style={[styles.tabText, tab === "UNREAD" && styles.tabTextActive]}>
                Pendientes ({unread.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, tab === "READ" && styles.tabActive]}
              onPress={() => setTab("READ")}
            >
              <Text style={[styles.tabText, tab === "READ" && styles.tabTextActive]}>
                Leídas ({read.length})
              </Text>
            </TouchableOpacity>
          </View>

          {tab === "UNREAD" && unread.length > 0 && (
            <TouchableOpacity style={styles.markAll} onPress={onMarkAllRead}>
              <Ionicons name="checkmark-done-outline" size={18} color={Colors.primary} />
              <Text style={styles.markAllText}>Marcar todas como leídas</Text>
            </TouchableOpacity>
          )}

          {error && (
            <Text style={styles.errorText}>
              No se han podido actualizar los avisos. Se muestran los últimos cargados.
            </Text>
          )}

          {/* LISTA */}
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {shown.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons
                  name={tab === "UNREAD" ? "checkmark-circle-outline" : "mail-open-outline"}
                  size={44}
                  color={tab === "UNREAD" ? Colors.success : Colors.textSecondary}
                />
                <Text style={styles.emptyTitle}>
                  {tab === "UNREAD"
                    ? notifications.length === 0
                      ? "Todo está al día"
                      : "No tienes avisos pendientes"
                    : "No hay avisos leídos"}
                </Text>
                <Text style={styles.emptyText}>
                  {tab === "UNREAD"
                    ? notifications.length === 0
                      ? "No tienes acciones ni avisos pendientes."
                      : "Los avisos que marques como leídos están en la pestaña «Leídas»."
                    : "Aquí aparecerán los avisos que marques como leídos."}
                </Text>
              </View>
            ) : (
              shown.map((n) => {
                const color = priorityColor(n.priority);

                return (
                  <TouchableOpacity
                    key={n.id}
                    style={[styles.card, { borderLeftColor: color }, n.read && styles.cardRead]}
                    onPress={() => onOpen(n)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.iconWrap, { backgroundColor: `${color}20` }]}>
                      <Ionicons name={KIND_ICONS[n.kind]} size={22} color={color} />
                    </View>

                    <View style={styles.content}>
                      <View style={styles.cardTitleRow}>
                        {!n.read && <View style={[styles.unreadDot, { backgroundColor: color }]} />}
                        <Text
                          style={[styles.cardTitle, n.read && styles.cardTitleRead]}
                          numberOfLines={2}
                        >
                          {n.title}
                        </Text>
                      </View>

                      <Text style={[styles.priority, { color }]}>
                        {PRIORITY_LABELS[n.priority]}
                      </Text>

                      <Text style={styles.message}>{n.message}</Text>

                      {n.target && (
                        <Text style={styles.link}>
                          {isAdmin && n.target === "Loans" ? "Ir a préstamos" : TARGET_LABELS[n.target]} ›
                        </Text>
                      )}
                    </View>

                    <TouchableOpacity
                      style={styles.toggleButton}
                      onPress={() => onToggleRead(n)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel={
                        n.read ? "Marcar como no leída" : "Marcar como leída"
                      }
                    >
                      <Ionicons
                        name={n.read ? "arrow-undo-outline" : "checkmark-circle-outline"}
                        size={26}
                        color={n.read ? Colors.textSecondary : Colors.primary}
                      />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(20, 48, 52, 0.45)",
  },
  sheet: {
    backgroundColor: Colors.backgroundLight,
    borderTopLeftRadius: Spacing.radiusLarge,
    borderTopRightRadius: Spacing.radiusLarge,
    paddingTop: Spacing.sm,
    maxHeight: "88%",
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    marginBottom: Spacing.sm,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  headerTexts: { flex: 1 },
  titleRow: { flexDirection: "row", alignItems: "center" },
  title: { ...Typography.subheading, fontSize: 20, color: Colors.primaryDark },
  spinner: { marginLeft: Spacing.sm },
  subtitle: { ...Typography.small, color: Colors.textSecondary, marginTop: 2 },
  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },

  tabs: {
    flexDirection: "row",
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 4,
    marginHorizontal: Spacing.lg,
  },
  tab: {
    flex: 1,
    paddingVertical: Spacing.sm,
    alignItems: "center",
    borderRadius: Spacing.radiusSmall,
  },
  tabActive: { backgroundColor: Colors.primary },
  tabText: { ...Typography.button, fontSize: 14, color: Colors.textSecondary },
  tabTextActive: { color: Colors.textLight },

  markAll: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.md,
    gap: Spacing.xs,
  },
  markAllText: { ...Typography.small, color: Colors.primary, fontFamily: Typography.button.fontFamily },

  errorText: {
    ...Typography.small,
    color: Colors.error,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.sm,
  },

  list: { flexGrow: 0, flexShrink: 1 },
  listContent: { padding: Spacing.md, paddingHorizontal: Spacing.lg, gap: Spacing.sm },

  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderLeftWidth: 5,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
  },
  cardRead: { opacity: 0.65 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.sm,
  },
  content: { flex: 1 },
  cardTitleRow: { flexDirection: "row", alignItems: "center" },
  unreadDot: { width: 9, height: 9, borderRadius: 5, marginRight: Spacing.xs },
  cardTitle: { ...Typography.subheading, flex: 1, fontSize: 15, color: Colors.primaryDark },
  cardTitleRead: { fontFamily: Typography.body.fontFamily },
  priority: {
    ...Typography.small,
    fontSize: 11,
    fontFamily: Typography.button.fontFamily,
    marginTop: 2,
  },
  message: { ...Typography.small, color: Colors.textSecondary, lineHeight: 18, marginTop: 4 },
  link: {
    ...Typography.small,
    color: Colors.primary,
    fontFamily: Typography.button.fontFamily,
    marginTop: Spacing.xs,
  },
  toggleButton: { marginLeft: Spacing.sm, paddingTop: 2 },

  empty: { alignItems: "center", paddingVertical: Spacing.xl, paddingHorizontal: Spacing.lg },
  emptyTitle: { ...Typography.subheading, color: Colors.primaryDark, marginTop: Spacing.sm },
  emptyText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.xs,
    fontSize: 14,
  },
});
