import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useAuth } from "../../context/AuthContext";
import { Colors, Typography, Spacing } from "../../theme";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import type { NotificationWithRead } from "../../types/notification";
import { priorityColor } from "../../utils/notifications";
import { useNotifications } from "../../hooks/useNotifications";
import ActiveLoansPreview from "../../components/ActiveLoansPreview";
import NotificationsModal from "../../components/NotificationsModal";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "Home">,
  NativeStackScreenProps<MainStackParamList>
>;

export default function HomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { userData, adminData, role, firebaseUser } = useAuth();

  const firstName = adminData?.name ?? userData?.name ?? "usuario";
  const isAdmin = role === "admin";

  const {
    notifications,
    unreadCount,
    topPriority,
    loading: loadingNotif,
    error: notifError,
    reload,
    markAsRead,
    markAsUnread,
    markAllAsRead,
  } = useNotifications(firebaseUser?.uid, isAdmin, userData);

  const [notificationsVisible, setNotificationsVisible] = useState(false);

  // Al volver a Inicio se actualizan los avisos (como mucho cada 30 s).
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  const openNotifications = () => {
    setNotificationsVisible(true);
    void reload(true);
  };

  const handleOpenNotification = (notification: NotificationWithRead) => {
    markAsRead(notification.id);

    if (!notification.target) return;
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

  const handleToggleRead = (notification: NotificationWithRead) => {
    if (notification.read) {
      markAsUnread(notification.id);
    } else {
      markAsRead(notification.id);
    }
  };

  const badgeColor = topPriority
    ? priorityColor(topPriority)
    : Colors.primary;
  const firstLoad = loadingNotif && notifications.length === 0;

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
            onPress={openNotifications}
            accessibilityRole="button"
            accessibilityLabel={
              unreadCount > 0
                ? `Abrir notificaciones, ${unreadCount} sin leer`
                : "Abrir notificaciones"
            }
          >
            {firstLoad ? (
              <ActivityIndicator size="small" color={Colors.primaryDark} />
            ) : (
              <>
                <Ionicons
                  name={
                    unreadCount > 0
                      ? "notifications"
                      : "notifications-outline"
                  }
                  size={22}
                  color={Colors.primaryDark}
                />

                {unreadCount > 0 && (
                  <View style={[styles.badge, { backgroundColor: badgeColor }]}>
                    <Text style={styles.badgeText}>
                      {unreadCount > 9 ? "9+" : unreadCount}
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
            <Ionicons
              name="qr-code-outline"
              size={32}
              color={Colors.textLight}
            />
            <Text style={styles.actionTitleLight}>Escanear QR</Text>
            <Text style={styles.actionSubLight}>Identifica un material</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionCard,
              { backgroundColor: Colors.primaryLight },
            ]}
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
            <Text style={styles.actionTitle}>{isAdmin ? "Préstamos" : "Mis préstamos"}</Text>
            <Text style={styles.actionSub}>
              {isAdmin ? "Gestiona los préstamos activos" : "Consulta y devuelve"}
            </Text>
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

        <ActiveLoansPreview
          isAdmin={isAdmin}
          userId={userData?.id}
          onSeeAll={() => navigation.navigate("Loans")}
          onOpenItem={(itemId) =>
            navigation.navigate("ItemDetail", { itemId })
          }
        />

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

            <TouchableOpacity
              style={[
                styles.adminCard,
                { backgroundColor: Colors.primaryLight },
              ]}
              onPress={() => navigation.navigate("ExportHistory")}
              activeOpacity={0.85}
            >
              <View style={styles.adminIcon}>
                <Ionicons
                  name="document-text-outline"
                  size={26}
                  color={Colors.textLight}
                />
              </View>

              <View style={styles.adminText}>
                <Text style={styles.adminTitle}>Historial de actividad</Text>
                <Text style={styles.adminSub}>
                  Genera informes PDF de préstamos, devoluciones e incidencias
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

      <NotificationsModal
        visible={notificationsVisible}
        isAdmin={isAdmin}
        notifications={notifications}
        loading={loadingNotif}
        error={notifError}
        onClose={() => setNotificationsVisible(false)}
        onOpen={handleOpenNotification}
        onToggleRead={handleToggleRead}
        onMarkAllRead={markAllAsRead}
      />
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
    paddingHorizontal: 3,
    borderRadius: 9,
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
});
