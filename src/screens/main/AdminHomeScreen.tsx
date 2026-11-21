import React from "react";
import { ScrollView, Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import { useAuth } from "../../context/AuthContext";
import { Colors, Spacing, Typography } from "../../theme";

type Props = BottomTabScreenProps<MainTabParamList, "Home">;

export default function AdminHomeScreen({ navigation }: Props) {
  const { adminData, firebaseUser } = useAuth();
  const name = adminData?.name ?? firebaseUser?.displayName?.split(" ")[0] ?? "admin";

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>Hola, {name}</Text>
      <Text style={styles.subtitle}>Panel de administración</Text>

      <View style={styles.card}>
        <Ionicons name="shield-checkmark-outline" size={42} color={Colors.primary} />
        <Text style={styles.cardTitle}>Sesión de administrador</Text>
        <Text style={styles.body}>
          Esta cuenta se ha identificado porque su documento está en la colección admins.
        </Text>
        <Text style={styles.email}>{adminData?.email ?? firebaseUser?.email}</Text>
      </View>

      <Text style={styles.sectionTitle}>Accesos</Text>
      <TouchableOpacity style={styles.action} onPress={() => navigation.navigate("Catalog")}>
        <Ionicons name="cube-outline" size={24} color={Colors.primary} />
        <View style={styles.actionText}>
          <Text style={styles.actionTitle}>Materiales</Text>
          <Text style={styles.body}>Abrir el catálogo</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.action} onPress={() => navigation.navigate("Scan")}>
        <Ionicons name="scan-outline" size={24} color={Colors.primary} />
        <View style={styles.actionText}>
          <Text style={styles.actionTitle}>Escanear material</Text>
          <Text style={styles.body}>Identificar mediante NFC</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.backgroundLight },
  container: { padding: Spacing.lg, paddingTop: Spacing.xxl, paddingBottom: Spacing.xxl },
  title: { ...Typography.heading, color: Colors.primaryDark, fontSize: 24 },
  subtitle: { ...Typography.body, color: Colors.textSecondary, marginTop: Spacing.xs, marginBottom: Spacing.lg },
  card: { backgroundColor: Colors.surface, borderRadius: Spacing.radiusLarge, padding: Spacing.xl, alignItems: "center", borderWidth: 1, borderColor: Colors.border },
  cardTitle: { ...Typography.subheading, color: Colors.primaryDark, marginTop: Spacing.md },
  body: { ...Typography.body, color: Colors.textSecondary, textAlign: "center", marginTop: Spacing.xs },
  email: { ...Typography.small, color: Colors.primary, marginTop: Spacing.md },
  sectionTitle: { ...Typography.subheading, color: Colors.primaryDark, marginTop: Spacing.xl, marginBottom: Spacing.sm },
  action: { flexDirection: "row", alignItems: "center", backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium, borderWidth: 1, borderColor: Colors.border, padding: Spacing.md, marginTop: Spacing.sm },
  actionText: { flex: 1, marginLeft: Spacing.md },
  actionTitle: { ...Typography.subheading, color: Colors.primaryDark },
});
