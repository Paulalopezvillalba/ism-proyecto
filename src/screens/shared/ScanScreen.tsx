import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Typography, Spacing } from "../../theme";

export default function ScanScreen() {
  return (
    <View style={styles.container}>
      <Ionicons name="qr-code-outline" size={64} color={Colors.primary} />
      <Text style={styles.title}>Escanear QR</Text>
      <Text style={styles.subtitle}>
        Próximamente: apunta la cámara al código QR de un material para ver su ficha.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.lg,
  },
  title: {
    ...Typography.heading,
    color: Colors.primaryDark,
    marginTop: Spacing.md,
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.sm,
  },
});