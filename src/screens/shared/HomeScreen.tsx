import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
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
import { getReturnsOverview } from "../../services/returnsService";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "Home">,
  NativeStackScreenProps<MainStackParamList>
>;

export default function HomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { userData, adminData, role, firebaseUser } = useAuth();
  const [loadingNotif, setLoadingNotif] = useState(false);

  const firstName = adminData?.name ?? userData?.name ?? "usuario";
  const isAdmin = role === "admin";

  const showNotifications = async () => {
    if (loadingNotif) return;
    setLoadingNotif(true);
    try {
      if (isAdmin && firebaseUser?.uid) {
        const overview = await getReturnsOverview(firebaseUser.uid);
        const toCreate = overview.loansToReturn.length;
        const toConfirm = overview.returnsToConfirm.length;

        if (toCreate === 0 && toConfirm === 0) {
          Alert.alert(
            "Notificaciones",
            "No tienes acciones pendientes. Todo al día ✅"
          );
          return;
        }

        const lines: string[] = [];
        if (toCreate > 0) {
          lines.push(`• ${toCreate} ${toCreate === 1 ? "devolución" : "devoluciones"} por crear`);
        }
        if (toConfirm > 0) {
          lines.push(
            `• ${toConfirm} ${toConfirm === 1 ? "devolución" : "devoluciones"} por confirmar`
          );
        }
        Alert.alert("Notificaciones", lines.join("\n"));
      } else {
        // Usuario normal
        const lines: string[] = [];

        if (userData?.blocked) {
          lines.push("• Tu cuenta está bloqueada. Contacta con tu administrador.");
        }
        if (userData?.punishment && userData.punishment > 0) {
          lines.push(
            `• Tienes ${userData.punishment} ${userData.punishment === 1 ? "penalización" : "penalizaciones"}. Evita devolver tarde para no bloquear tu cuenta.`
          );
        }
        if (userData?.loaned_items && userData.loaned_items.length > 0) {
          lines.push(
            `• Tienes ${userData.loaned_items.length} ${userData.loaned_items.length === 1 ? "préstamo activo" : "préstamos activos"}.`
          );
        }

        if (lines.length === 0) {
          Alert.alert("Notificaciones", "No tienes notificaciones nuevas.");
        } else {
          Alert.alert("Notificaciones", lines.join("\n"));
        }
      }
    } catch (e) {
      console.warn("Error cargando notificaciones:", e);
      Alert.alert("Notificaciones", "No se han podido cargar. Inténtalo de nuevo.");
    } finally {
      setLoadingNotif(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.xxl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* HEADER */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting}>Hola, {firstName} 👋</Text>
          <Text style={styles.subGreeting}>
            {isAdmin ? "Panel de administración" : "¿Qué necesitas hoy?"}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.bellButton}
          onPress={showNotifications}
          disabled={loadingNotif}
        >
          {loadingNotif ? (
            <ActivityIndicator size="small" color={Colors.primaryDark} />
          ) : (
            <Ionicons name="notifications-outline" size={22} color={Colors.primaryDark} />
          )}
        </TouchableOpacity>
      </View>

      {/* ACCIONES RÁPIDAS */}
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

      {/* PRÉSTAMOS ACTIVOS */}
      <Text style={styles.sectionTitle}>Préstamos activos</Text>

      <View style={styles.emptyCard}>
        <Ionicons name="checkmark-circle-outline" size={40} color={Colors.success} />
        <Text style={styles.emptyTitle}>No tienes préstamos activos</Text>
        <Text style={styles.emptySub}>
          Cuando solicites material, aparecerá aquí.
        </Text>
      </View>

      {/* GESTIÓN DE USUARIOS (solo admin) */}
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
            <View style={{ flex: 1 }}>
              <Text style={styles.adminTitle}>Usuarios</Text>
              <Text style={styles.adminSub}>
                Consulta alumnos y gestiona penalizaciones
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color={Colors.textLight} />
          </TouchableOpacity>
        </>
      )}
    </ScrollView>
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