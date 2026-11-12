import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Typography, Spacing } from "../../theme";

export default function ScanScreen() {
  return (
    <View style={styles.container}>
      <View style={styles.nfcCircle}>
        <Ionicons name="scan" size={80} color={Colors.primary} />
      </View>

      <Text style={styles.title}>Escanea un material</Text>

      <Text style={styles.subtitle}>
        Acerca tu móvil a la etiqueta NFC del objeto para identificarlo.
      </Text>

      <View style={styles.badge}>
        <Ionicons name="information-circle-outline" size={16} color={Colors.textSecondary} />
        <Text style={styles.badgeText}>Próximamente disponible</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  nfcCircle: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: Colors.surface,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: Colors.primary,
    marginBottom: Spacing.xl,
  },
  title: {
    ...Typography.heading,
    color: Colors.primaryDark,
    textAlign: "center",
    fontSize: 22,
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Spacing.radiusRound,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  badgeText: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginLeft: Spacing.xs,
  },
});