import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { signOut } from "firebase/auth";
import { auth } from "../../../firebase";
import { useAuth } from "../../context/AuthContext";
import { Colors, Typography, Spacing } from "../../theme";

const DEGREE_LABELS: Record<string, string> = {
  COMPUTING: "Ingeniería Informática",
  ELECTRICAL: "Ingeniería Eléctrica",
  MECHANICAL: "Ingeniería Mecánica",
  ELECTRONICS: "Ingeniería Electrónica Industrial",
  CHEMISTRY: "Química",
  BIOLOGY: "Biología",
  VETERINARY: "Veterinaria",
};

export default function ProfileScreen() {
  const { userData, adminData, accountCollection, firebaseUser } = useAuth();
  const profile = accountCollection === "admins" ? adminData : userData;

  const initials = `${profile?.name?.[0] ?? ""}${
    profile?.lastname?.[0] ?? ""
  }`.toUpperCase();

  const handleLogout = () => {
    Alert.alert("Cerrar sesión", "¿Seguro que quieres salir?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Salir",
        style: "destructive",
        onPress: async () => {
          try {
            await signOut(auth);
          } catch (e) {
            console.warn("Error al cerrar sesión:", e);
          }
        },
      },
    ]);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>Mi perfil</Text>

      {/* CABECERA CON AVATAR */}
      <View style={styles.headerCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials || "?"}</Text>
        </View>

        <Text style={styles.name}>
          {profile?.name ?? "—"} {profile?.lastname ?? ""}
        </Text>
        <Text style={styles.email}>{profile?.email ?? firebaseUser?.email ?? "—"}</Text>

        {accountCollection === "admins" && (
          <View style={styles.degreeBadge}>
            <Text style={styles.degreeText}>Administrador</Text>
          </View>
        )}

        {userData?.degree && (
          <View style={styles.degreeBadge}>
            <Text style={styles.degreeText}>
              {DEGREE_LABELS[userData.degree] ?? userData.degree}
            </Text>
          </View>
        )}

        {userData?.blocked && (
          <View style={styles.blockedBanner}>
            <Ionicons name="lock-closed" size={16} color={Colors.textLight} />
            <Text style={styles.blockedText}>Cuenta bloqueada</Text>
          </View>
        )}
      </View>

      {/* ESTADÍSTICAS */}
      {userData && <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{userData?.loaned_items?.length ?? 0}</Text>
          <Text style={styles.statLabel}>Préstamos activos</Text>
        </View>

        <View style={styles.statBox}>
          <Text style={styles.statValue}>{userData?.punishment ?? 0}</Text>
          <Text style={styles.statLabel}>Penalizaciones</Text>
        </View>
      </View>}

      {/* CERRAR SESIÓN */}
      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Ionicons name="log-out-outline" size={20} color={Colors.error} />
        <Text style={styles.logoutText}>Cerrar sesión</Text>
      </TouchableOpacity>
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
    paddingTop: Spacing.xxl,
    paddingBottom: Spacing.xxl,
  },
  title: {
    ...Typography.heading,
    color: Colors.primaryDark,
    fontSize: 24,
    marginBottom: Spacing.lg,
  },
  headerCard: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.xl,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.lg,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  avatarText: {
    ...Typography.heading,
    color: Colors.textLight,
    fontSize: 28,
  },
  name: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 20,
    textAlign: "center",
  },
  email: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
    fontSize: 14,
  },
  degreeBadge: {
    marginTop: Spacing.md,
    backgroundColor: Colors.backgroundLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Spacing.radiusRound,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  degreeText: {
    ...Typography.small,
    color: Colors.primaryDark,
    fontFamily: Typography.button.fontFamily,
  },
  blockedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.error,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Spacing.radiusRound,
    marginTop: Spacing.md,
  },
  blockedText: {
    ...Typography.small,
    color: Colors.textLight,
    fontFamily: Typography.button.fontFamily,
    marginLeft: Spacing.xs,
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.lg,
  },
  statBox: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.lg,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    marginHorizontal: Spacing.xs,
  },
  statValue: {
    ...Typography.heading,
    color: Colors.primary,
    fontSize: 28,
  },
  statLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
    textAlign: "center",
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.error,
    padding: Spacing.md,
    borderRadius: Spacing.radiusMedium,
    marginTop: Spacing.md,
  },
  logoutText: {
    ...Typography.button,
    color: Colors.error,
    marginLeft: Spacing.sm,
  },
});
