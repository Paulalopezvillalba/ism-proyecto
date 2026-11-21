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
import { useAuth } from "../../context/AuthContext";
import { Colors, Typography, Spacing } from "../../theme";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";

type Props = BottomTabScreenProps<MainTabParamList, "Home">;

export default function HomeScreen({ navigation }: Props) {
  const { userData, adminData, role } = useAuth();

  const firstName = adminData?.name ?? userData?.name ?? "usuario";
  const isAdmin = role === "admin";

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hola, {firstName} 👋</Text>
          <Text style={styles.subGreeting}>
            {isAdmin ? "Panel de administración" : "¿Qué necesitas hoy?"}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.bellButton}
          onPress={() =>
            Alert.alert("Notificaciones", "Próximamente: verás aquí tus avisos.")
          }
        >
          <Ionicons name="notifications-outline" size={22} color={Colors.primaryDark} />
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
});