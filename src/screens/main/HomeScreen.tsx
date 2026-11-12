import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Alert } from "react-native";
import { signOut } from "firebase/auth";
import { auth } from "../../../firebase";
import { useAuth } from "../../context/AuthContext";
import { Colors, Typography, Spacing } from "../../theme";

export default function HomeScreen() {
  const { userData, firebaseUser } = useAuth();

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
    <View style={styles.container}>
      <Text style={styles.logo}>Trady</Text>
      <Text style={styles.title}>
        Hola, {userData?.name ?? firebaseUser?.email ?? "usuario"} 👋
      </Text>
      <Text style={styles.subtitle}>
        Aquí irán tu catálogo, el escaneo NFC y tus préstamos.
      </Text>

      <TouchableOpacity style={styles.button} onPress={handleLogout}>
        <Text style={styles.buttonText}>Cerrar sesión</Text>
      </TouchableOpacity>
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
  logo: {
    ...Typography.logo,
    color: Colors.primary,
    marginBottom: Spacing.md,
  },
  title: {
    ...Typography.heading,
    color: Colors.primaryDark,
    textAlign: "center",
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  button: {
    backgroundColor: Colors.primary,
    padding: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: Spacing.radiusMedium,
    alignItems: "center",
  },
  buttonText: {
    ...Typography.button,
    color: Colors.textLight,
  },
});