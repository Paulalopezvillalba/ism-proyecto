import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Typography, Spacing } from "../../theme";

export default function CatalogScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Catálogo</Text>
      <Text style={styles.subtitle}>0 materiales disponibles</Text>

      <View style={styles.emptyCard}>
        <Ionicons name="cube-outline" size={60} color={Colors.primaryLight} />
        <Text style={styles.emptyTitle}>Catálogo vacío</Text>
        <Text style={styles.emptySub}>
          Próximamente podrás explorar aquí todos los materiales disponibles
          para préstamo.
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
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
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