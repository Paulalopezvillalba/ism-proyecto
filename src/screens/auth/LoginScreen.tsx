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

import {
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  reload,
} from "firebase/auth";

import { auth } from "../../../firebase";
import { findAccount } from "../../services/accountService";

import { Colors, Typography, Spacing } from "../../theme";

export default function LoginScreen({ navigation }: any) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async () => {
    if (loading) return;

    const correo = email.trim().toLowerCase();

    // 1. Comprobar campos vacíos
    if (!correo || !password) {
      Alert.alert(
        "Campos incompletos",
        "Introduce tu correo universitario y contraseña."
      );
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

      // 3. Iniciar sesión con Firebase
      const credential = await signInWithEmailAndPassword(
        auth,
        correo,
        password
      );

      // 4. Actualizar información del usuario
      await reload(credential.user);

      // 5. Comprobar si el correo está verificado
      if (!credential.user.emailVerified) {
        let correoEnviado = false;
        try {
          await sendEmailVerification(credential.user);
          correoEnviado = true;
        } finally {
          await signOut(auth);
        }

        Alert.alert(
          "Correo sin verificar",
          correoEnviado
            ? "Te hemos enviado un nuevo enlace de verificación. Revisa tu correo y la carpeta de spam."
            : "No hemos podido enviar el correo de verificación. Inténtalo de nuevo."
        );

        return;
      }

      // Authentication valida la contraseña; la colección determina el perfil.
      const account = await findAccount(credential.user);
      if (!account) {
        await signOut(auth).catch(() => {});
        Alert.alert(
          "Cuenta no configurada",
          "Tu correo y contraseña son correctos, pero no existe un perfil asociado en users ni en admins. Contacta con el administrador."
        );
        return;
      }

      if (account.collection === "admins") {
        Alert.alert(
          "Sesión iniciada como administrador",
          `Bienvenido${account.data.name ? `, ${account.data.name}` : ""}.`
        );
      }

      // El AuthContext actualiza la navegación cuando termina de cargar el perfil.
    } catch (error: any) {
      console.log("Error en el inicio de sesión:", error);

      if (error instanceof Error && error.message === "ACCOUNT_IN_MULTIPLE_COLLECTIONS") {
        await signOut(auth).catch(() => {});
        Alert.alert(
          "Cuenta ambigua",
          "El correo aparece en users y admins. Contacta con el administrador para corregir los datos."
        );
      } else if (error.code === "permission-denied") {
        Alert.alert(
          "Sin permisos en Firestore",
          "Firebase Authentication aceptó la cuenta, pero las reglas de Firestore no permiten consultar su perfil. Revisa los permisos de lectura de users y admins."
        );
      } else if (error.code === "auth/invalid-credential") {
        Alert.alert(
          "Datos incorrectos",
          "El correo o la contraseña no son correctos."
        );
      } else if (error.code === "auth/user-not-found") {
        Alert.alert(
          "Cuenta inexistente",
          "No existe ninguna cuenta con este correo."
        );
      } else if (error.code === "auth/wrong-password") {
        Alert.alert(
          "Contraseña incorrecta",
          "Comprueba tu contraseña e inténtalo de nuevo."
        );
      } else if (error.code === "auth/too-many-requests") {
        Alert.alert(
          "Demasiados intentos",
          "Has realizado demasiados intentos. Espera un momento antes de volver a intentarlo."
        );
      } else if (error.code === "auth/network-request-failed") {
        Alert.alert("Error de conexión", "Comprueba tu conexión a Internet.");
      } else {
        Alert.alert(
          "Error",
          "No se ha podido iniciar sesión. Inténtalo de nuevo."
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
        {/* LOGO */}
        <Text style={styles.logo}>Trady</Text>

        {/* TÍTULOS */}
        <Text style={styles.title}>¡Qué alegría verte!</Text>

        <Text style={styles.subtitle}>
          Inicia sesión y vuelve a tu comunidad universitaria.
        </Text>

        {/* CORREO */}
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

        {/* CONTRASEÑA */}
        <Text style={styles.label}>Contraseña</Text>

        <View style={styles.passwordContainer}>
          <TextInput
            style={styles.passwordInput}
            placeholder="Introduce tu contraseña"
            placeholderTextColor={Colors.textSecondary}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
          />

          <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
            <Text style={styles.showPassword}>
              {showPassword ? "Ocultar" : "Ver"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* RECUPERAR CONTRASEÑA */}
        <TouchableOpacity
          style={styles.forgotContainer}
          onPress={() => navigation.navigate("ForgotPassword")}
          disabled={loading}
        >
          <Text style={styles.forgotText}>
            ¿Has olvidado tu contraseña?
          </Text>
        </TouchableOpacity>

        {/* BOTÓN LOGIN */}
        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleLogin}
          disabled={loading}
          activeOpacity={0.8}
        >
          {loading ? (
            <ActivityIndicator color={Colors.textLight} />
          ) : (
            <Text style={styles.buttonText}>Iniciar sesión</Text>
          )}
        </TouchableOpacity>

        {/* IR AL REGISTRO */}
        <TouchableOpacity
          onPress={() => navigation.navigate("Register")}
          disabled={loading}
        >
          <Text style={styles.registerText}>
            ¿Todavía no tienes cuenta? Regístrate
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ESTILOS DE TRADY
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

  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },

  passwordInput: {
    flex: 1,
    paddingVertical: Spacing.md,
    fontFamily: Typography.body.fontFamily,
    fontSize: Typography.body.fontSize,
    color: Colors.text,
  },

  showPassword: {
    color: Colors.primary,
    fontFamily: Typography.button.fontFamily,
    fontSize: 13,
    paddingLeft: Spacing.sm,
  },

  forgotContainer: {
    alignItems: "flex-end",
    marginBottom: Spacing.lg,
  },

  forgotText: {
    ...Typography.body,
    fontSize: 13,
    color: Colors.primary,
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

  registerText: {
    ...Typography.subheading,
    fontSize: 14,
    color: Colors.primary,
    textAlign: "center",
    marginTop: Spacing.xl,
  },
});
