import React, { useState } from "react";

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";

import { sendPasswordResetEmail } from "firebase/auth";

import { auth } from "../../../firebase";
import { Colors, Typography, Spacing } from "../../theme";

export default function ForgotPasswordScreen({ navigation }: any) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const handleReset = async () => {
    if (loading) return;

    const correo = email.trim().toLowerCase();

    // 1. Comprobar campo vacío
    if (!correo) {
      Alert.alert("Campo vacío", "Introduce tu correo universitario.");
      return;
    }

    // 2. Comprobar dominio universitario
    if (!/^[^@\s]+@uco\.es$/i.test(correo)) {
      Alert.alert(
        "Correo no válido",
        "Debes utilizar tu correo universitario (@uco.es)."
      );
      return;
    }

    try {
      setLoading(true);
      await sendPasswordResetEmail(auth, correo);

      Alert.alert(
        "Correo enviado",
        "Si la cuenta existe, recibirás un enlace para restablecer la contraseña. Revisa también la carpeta de spam.",
        [{ text: "Volver al login", onPress: () => navigation.goBack() }]
      );
    } catch (error: any) {
      console.log("Error al enviar el correo de recuperación:", error);

      // No revelamos si el correo existe o no por seguridad
      if (error.code === "auth/user-not-found") {
        Alert.alert(
          "Correo enviado",
          "Si la cuenta existe, recibirás un enlace para restablecer la contraseña.",
          [{ text: "Volver al login", onPress: () => navigation.goBack() }]
        );
      } else if (error.code === "auth/network-request-failed") {
        Alert.alert(
          "Error de conexión",
          "Comprueba tu conexión a Internet e inténtalo de nuevo."
        );
      } else {
        Alert.alert(
          "Error",
          "No se ha podido procesar la solicitud. Inténtalo de nuevo."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === "ios" ? undefined : "height"}
      keyboardVerticalOffset={0}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets={true}
      >
        <Text style={styles.logo}>Trady</Text>

        <Text style={styles.title}>Recuperar contraseña</Text>

        <Text style={styles.subtitle}>
          Introduce tu correo universitario y te enviaremos un enlace para
          restablecerla.
        </Text>

        <Text style={styles.label}>Correo universitario</Text>

        <TextInput
          style={styles.input}
          placeholder="nombre@uco.es"
          placeholderTextColor={Colors.textSecondary}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleReset}
          disabled={loading}
          activeOpacity={0.8}
        >
          {loading ? (
            <ActivityIndicator color={Colors.textLight} />
          ) : (
            <Text style={styles.buttonText}>Enviar enlace</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => navigation.goBack()}
          disabled={loading}
        >
          <Text style={styles.backText}>Volver al inicio de sesión</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },

  container: {
    flexGrow: 1,
    justifyContent: "center",
    padding: Spacing.lg,
  },

  logo: {
    ...Typography.logo,
    color: Colors.primary,
    textAlign: "center",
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

  label: {
    ...Typography.subheading,
    fontSize: 14,
    color: Colors.primaryDark,
    marginBottom: Spacing.sm,
  },

  input: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    fontFamily: Typography.body.fontFamily,
    fontSize: Typography.body.fontSize,
    color: Colors.text,
  },

  button: {
    backgroundColor: Colors.primary,
    padding: Spacing.md,
    borderRadius: Spacing.radiusMedium,
    alignItems: "center",
    marginTop: Spacing.sm,
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  buttonText: {
    ...Typography.button,
    color: Colors.textLight,
  },

  backText: {
    ...Typography.subheading,
    fontSize: 14,
    color: Colors.primary,
    textAlign: "center",
    marginTop: Spacing.xl,
  },
});