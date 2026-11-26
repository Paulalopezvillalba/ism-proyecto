import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Typography, Spacing } from "../../theme";

export default function LoansScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Mis préstamos NUEVA</Text>
      <Text style={{ color: "red", marginBottom: 8 }}>
        DEBUG usuario={String(userData?.id)} | cargando={String(loading)} | error={String(error)} | préstamos={loans.length}
      </Text>

      <View style={styles.emptyCard}>
        <Ionicons name="book-outline" size={60} color={Colors.primaryLight} />
        <Text style={styles.emptyTitle}>No tienes préstamos activos</Text>
        <Text style={styles.emptySub}>
          Cuando solicites material desde el catálogo, aparecerá aquí con su fecha de devolución.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
    padding: Spacing.lg,
    paddingTop: Spacing.xxl,
  },
  title: {
    ...Typography.heading,
    color: Colors.primaryDark,
    fontSize: 24,
    marginBottom: Spacing.lg,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.xl,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: Spacing.lg,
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
    marginTop: Spacing.sm,
    fontSize: 14,
  },
});