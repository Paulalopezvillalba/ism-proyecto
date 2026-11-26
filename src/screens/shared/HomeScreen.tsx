import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { useAuth } from "../../context/AuthContext";
import { Colors, Typography, Spacing } from "../../theme";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type {
  Notification,
  NotificationPriority,
} from "../../types/notification";
import {
  getAdminNotifications,
  getUserNotifications,
} from "../../services/notificationsService";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "Home">,
  NativeStackScreenProps<MainStackParamList>
>;

function priorityColor(priority: NotificationPriority): string {
  if (priority === "URGENT") return Colors.error;
  if (priority === "WARNING") return Colors.warning;
  return Colors.primary;
}

function priorityIcon(
  priority: NotificationPriority
): keyof typeof Ionicons.glyphMap {
  if (priority === "URGENT") return "alert-circle";
  if (priority === "WARNING") return "warning";
  return "information-circle";
}

function priorityLabel(priority: NotificationPriority): string {
  if (priority === "URGENT") return "Prioridad alta";
  if (priority === "WARNING") return "Atención";
  return "Información";
}

export default function HomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { userData, adminData, role, firebaseUser } = useAuth();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loadingNotif, setLoadingNotif] = useState(false);
  const [notificationsVisible, setNotificationsVisible] = useState(false);

  const firstName = adminData?.name ?? userData?.name ?? "usuario";
  const isAdmin = role === "admin";

  const loadNotifications = useCallback(async () => {
    const userId = firebaseUser?.uid;

    if (!userId) {
      setNotifications([]);
      return;
    }

    const data = isAdmin
      ? await getAdminNotifications(userId)
      : await getUserNotifications(userId, userData);

    setNotifications(data);
  }, [firebaseUser?.uid, isAdmin, userData]);

  useEffect(() => {
    void loadNotifications().catch((error) => {
      console.warn("Error cargando notificaciones:", error);
    });
  }, [loadNotifications]);

  const openNotifications = async () => {
    if (loadingNotif) return;

    setLoadingNotif(true);

    try {
      await loadNotifications();
      setNotificationsVisible(true);
    } catch (error) {
      console.warn("Error cargando notificaciones:", error);
      Alert.alert(
        "No se pudieron cargar",
        "Inténtalo de nuevo dentro de unos segundos."
      );
    } finally {
      setLoadingNotif(false);
    }
  };

  const handleNotificationPress = (notification: Notification) => {
    setNotificationsVisible(false);

    if (notification.target === "Loans") {
      navigation.navigate("Loans");
    }

    if (notification.target === "Returns" && isAdmin) {
      navigation.navigate("Returns");
    }

    if (notification.target === "Profile") {
      navigation.navigate("Profile");
    }
  };

  const importantCount = notifications.filter(
    (notification) => notification.priority !== "INFO"
  ).length;

  const shownCount = Math.min(importantCount, 9);

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: insets.top + Spacing.md,
            paddingBottom: insets.bottom + Spacing.xxl,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.greeting}>Hola, {firstName} 👋</Text>
            <Text style={styles.subGreeting}>
              {isAdmin ? "Panel de administración" : "¿Qué necesitas hoy?"}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.bellButton}
            onPress={() => void openNotifications()}
            disabled={loadingNotif}
            accessibilityRole="button"
            accessibilityLabel="Abrir notificaciones"
          >
            {loadingNotif ? (
              <ActivityIndicator size="small" color={Colors.primaryDark} />
            ) : (
              <>
                <Ionicons
                  name="notifications-outline"
                  size={22}
                  color={Colors.primaryDark}
                />

                {importantCount > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {importantCount > 9 ? "9+" : shownCount}
                    </Text>
                  </View>
                )}
              </>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Acciones rápidas</Text>

        <View style={styles.grid}>
          <TouchableOpacity
            style={[styles.actionCard, { backgroundColor: Colors.primary }]}
            onPress={() => navigation.navigate("Scan")}
          >
            <Ionicons name="qr-code-outline" size={32} color={Colors.textLight} />
            <Text style={styles.actionTitleLight}>Escanear QR</Text>
            <Text style={styles.actionSubLight}>Identifica un material</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, { backgroundColor: Colors.primaryLight }]}
            onPress={() => navigation.navigate("Catalog")}
          >
            <Ionicons name="grid" size={32} color={Colors.textLight} />
            <Text style={styles.actionTitleLight}>
              {isAdmin ? "Inventario" : "Catálogo"}
            </Text>
            <Text style={styles.actionSubLight}>
              {isAdmin ? "Gestiona materiales" : "Explora materiales"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.actionCardOutline]}
            onPress={() => navigation.navigate("Loans")}
          >
            <Ionicons name="book" size={32} color={Colors.primary} />
            <Text style={styles.actionTitle}>Mis préstamos</Text>
            <Text style={styles.actionSub}>Consulta y devuelve</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.actionCardOutline]}
            onPress={() => navigation.navigate("Profile")}
          >
            <Ionicons name="person" size={32} color={Colors.primary} />
            <Text style={styles.actionTitle}>Mi perfil</Text>
            <Text style={styles.actionSub}>Datos y cuenta</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Préstamos activos</Text>

        <View style={styles.emptyCard}>
          <Ionicons
            name="checkmark-circle-outline"
            size={40}
            color={Colors.success}
          />
          <Text style={styles.emptyTitle}>Consulta tus préstamos</Text>
          <Text style={styles.emptySub}>
            Las fechas límite y devoluciones aparecen en la pestaña Préstamos.
          </Text>
        </View>

        {isAdmin && (
          <>
            <Text style={styles.sectionTitle}>Gestión de usuarios</Text>

            <TouchableOpacity
              style={styles.adminCard}
              onPress={() => navigation.navigate("Users")}
              activeOpacity={0.85}
            >
              <View style={styles.adminIcon}>
                <Ionicons name="people" size={26} color={Colors.textLight} />
              </View>

              <View style={styles.adminText}>
                <Text style={styles.adminTitle}>Usuarios</Text>
                <Text style={styles.adminSub}>
                  Consulta alumnos y gestiona penalizaciones
                </Text>
              </View>

              <Ionicons
                name="chevron-forward"
                size={22}
                color={Colors.textLight}
              />
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      <Modal
        visible={notificationsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNotificationsVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setNotificationsVisible(false)}
        >
          <Pressable
            style={styles.notificationsPanel}
            onPress={() => undefined}
          >
            <View style={styles.notificationsHeader}>
              <View>
                <Text style={styles.notificationsTitle}>Notificaciones</Text>
                <Text style={styles.notificationsSubtitle}>
                  {isAdmin
                    ? "Avisos de préstamos y devoluciones"
                    : "Avisos sobre tus préstamos y cuenta"}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setNotificationsVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Cerrar notificaciones"
              >
                <Ionicons name="close" size={22} color={Colors.primaryDark} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.notificationsList}
              contentContainerStyle={styles.notificationsListContent}
              showsVerticalScrollIndicator={false}
            >
              {notifications.length === 0 ? (
                <View style={styles.noNotifications}>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={42}
                    color={Colors.success}
                  />
                  <Text style={styles.noNotificationsTitle}>
                    Todo está al día
                  </Text>
                  <Text style={styles.noNotificationsText}>
                    No tienes acciones ni avisos pendientes.
                  </Text>
                </View>
              ) : (
                notifications.map((notification) => {
                  const color = priorityColor(notification.priority);

                  return (
                    <TouchableOpacity
                      key={notification.id}
                      style={[
                        styles.notificationCard,
                        {
                          borderLeftColor: color,
                        },
                      ]}
                      onPress={() => handleNotificationPress(notification)}
                      activeOpacity={notification.target ? 0.75 : 1}
                    >
                      <View
                        style={[
                          styles.notificationIcon,
                          { backgroundColor: `${color}20` },
                        ]}
                      >
                        <Ionicons
                          name={priorityIcon(notification.priority)}
                          size={22}
                          color={color}
                        />
                      </View>

                      <View style={styles.notificationContent}>
                        <View style={styles.notificationTitleRow}>
                          <Text style={styles.notificationTitle}>
                            {notification.title}
                          </Text>

                          <Text
                            style={[
                              styles.notificationPriority,
                              { color },
                            ]}
                          >
                            {priorityLabel(notification.priority)}
                          </Text>
                        </View>

                        <Text style={styles.notificationMessage}>
                          {notification.message}
                        </Text>

                        {notification.target && (
                          <Text style={styles.notificationAction}>
                            Toca para verlo
                          </Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },

  container: {
    padding: Spacing.lg,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: Spacing.xl,
  },

  headerText: {
    flex: 1,
  },

  greeting: {
    ...Typography.heading,
    color: Colors.primaryDark,
    fontSize: 24,
  },

  subGreeting: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: 2,
  },

  bellButton: {
    padding: Spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusRound,
    borderWidth: 1,
    borderColor: Colors.border,
    minWidth: 42,
    minHeight: 42,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: Spacing.md,
  },

  badge: {
    position: "absolute",
    top: -5,
    right: -5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.error,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: Colors.backgroundLight,
  },

  badgeText: {
    ...Typography.small,
    color: Colors.textLight,
    fontSize: 10,
    fontFamily: Typography.button.fontFamily,
  },

  sectionTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 16,
    marginBottom: Spacing.md,
    marginTop: Spacing.sm,
  },

  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: Spacing.lg,
  },

  actionCard: {
    width: "48%",
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    minHeight: 130,
    justifyContent: "space-between",
  },

  actionCardOutline: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  actionTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 15,
    marginTop: Spacing.sm,
  },

  actionTitleLight: {
    ...Typography.subheading,
    color: Colors.textLight,
    fontSize: 15,
    marginTop: Spacing.sm,
  },

  actionSub: {
    ...Typography.small,
    color: Colors.textSecondary,
  },

  actionSubLight: {
    ...Typography.small,
    color: Colors.textLight,
    opacity: 0.85,
  },

  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.xl,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.lg,
  },

  emptyTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    marginTop: Spacing.md,
    textAlign: "center",
  },

  emptySub: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.xs,
    fontSize: 14,
  },

  adminCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.primary,
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },

  adminIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.18)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.md,
  },

  adminText: {
    flex: 1,
  },

  adminTitle: {
    ...Typography.subheading,
    color: Colors.textLight,
    fontSize: 17,
  },

  adminSub: {
    ...Typography.small,
    color: Colors.textLight,
    opacity: 0.85,
    marginTop: 2,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(20, 48, 52, 0.45)",
    justifyContent: "center",
    padding: Spacing.lg,
  },

  notificationsPanel: {
    maxHeight: "78%",
    backgroundColor: Colors.backgroundLight,
    borderRadius: Spacing.radiusLarge,
    overflow: "hidden",
  },

  notificationsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.lg,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },

  notificationsTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
  },

  notificationsSubtitle: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginTop: 2,
  },

  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.backgroundLight,
    alignItems: "center",
    justifyContent: "center",
  },

  notificationsList: {
    flexGrow: 0,
  },

  notificationsListContent: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },

  notificationCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderLeftWidth: 5,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  notificationIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.sm,
  },

  notificationContent: {
    flex: 1,
  },

  notificationTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },

  notificationTitle: {
    ...Typography.subheading,
    flex: 1,
    color: Colors.primaryDark,
    fontSize: 15,
  },

  notificationPriority: {
    ...Typography.small,
    fontSize: 11,
    fontFamily: Typography.button.fontFamily,
  },

  notificationMessage: {
    ...Typography.small,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginTop: 4,
  },

  notificationAction: {
    ...Typography.small,
    color: Colors.primary,
    fontFamily: Typography.button.fontFamily,
    marginTop: Spacing.xs,
  },

  noNotifications: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
  },

  noNotificationsTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    marginTop: Spacing.sm,
  },

  noNotificationsText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.xs,
    fontSize: 14,
  },
});