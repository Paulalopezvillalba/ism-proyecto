import React, { useState } from "react";

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";

import {
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  signOut,
} from "firebase/auth";

import { doc, setDoc } from "firebase/firestore";

import { auth, db } from "../../../firebase";
//IMPORTAR ESTILOS
import { Colors, Typography, Spacing } from "../../theme";
import { Picker } from "@react-native-picker/picker";
//IMPORTAR ENUMS
import type { Degree } from "../../types/user";

export default function RegisterScreen({ navigation }: any) {
  const [nombre, setNombre] = useState("");
  const [apellidos, setApellidos] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [degree, setDegree] = useState<Degree | "">("");
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (loading) return;

    const correo = email.trim().toLowerCase();
    const nombreFinal = nombre.trim();
    const apellidosFinal = apellidos.trim();

    // 1. Comprobar campos vacíos
    if (
      !nombreFinal ||
      !apellidosFinal ||
      !correo ||
      !password ||
      !confirmPassword
    ) {
      Alert.alert("Error", "Completa todos los campos.");
      return;
    }

    // 2. Comprobar correo universitario
    if (!/^[^@\s]+@uco\.es$/i.test(correo)) {
      Alert.alert(
        "Correo no válido",
        "Necesitas un correo de la Universidad de Córdoba (@uco.es)."
      );
      return;
    }

    // 3. Comprobar contraseñas
    if (password !== confirmPassword) {
      Alert.alert("Error", "Las contraseñas no coinciden.");
      return;
    }

    if (password.length < 6) {
      Alert.alert(
        "Contraseña demasiado corta",
        "La contraseña debe tener al menos 6 caracteres."
      );
      return;
    }

    // 4. Comprobar la carrera
    if (!degree) {
      Alert.alert(
        "Carrera obligatoria",
        "Selecciona la carrera universitaria a la que perteneces."
      );
      return;
    }

    let cuentaCreada = false;

    try {
      setLoading(true);

      // 5. Crear usuario en Firebase Authentication
      const credential = await createUserWithEmailAndPassword(
        auth,
        correo,
        password
      );

      cuentaCreada = true;

      const user = credential.user;

      // 6. Guardar nombre completo en Authentication
      await updateProfile(user, {
        displayName: `${nombreFinal} ${apellidosFinal}`,
      });

      // 7. Crear documento del usuario en Firestore
      await setDoc(doc(db, "users", user.uid), {
        id: user.uid,
        name: nombreFinal,
        lastname: apellidosFinal,
        email: correo,
        degree: degree,
        blocked: false,
        loaned_items: [],
        punishment: 0,
      });

      console.log("Usuario guardado correctamente en Firestore:", user.uid);

      // 8. Enviar correo de verificación
      await sendEmailVerification(user);

      // 9. Cerrar sesión hasta verificar el correo
      await signOut(auth);

      // 10. Confirmar registro
      Alert.alert(
        "¡Bienvenida a Trady!",
        "Tu cuenta se ha creado correctamente y tus datos están guardados. Revisa tu correo universitario para verificar tu cuenta.",
        [
          {
            text: "Ir al Login",
            onPress: () => navigation.replace("Login"),
          },
        ]
      );
    } catch (error: any) {
      console.log("Error en el registro:", error);

      // Si la cuenta ya se creó, cerrar sesión
      if (cuentaCreada && auth.currentUser) {
        try {
          await signOut(auth);
        } catch (signOutError) {
          console.log("Error al cerrar sesión:", signOutError);
        }
      }

      if (error.code === "auth/email-already-in-use") {
        Alert.alert(
          "Correo registrado",
          "Este correo ya tiene una cuenta en Trady."
        );
      } else if (error.code === "auth/invalid-email") {
        Alert.alert("Error", "El correo electrónico no es válido.");
      } else if (error.code === "auth/weak-password") {
        Alert.alert(
          "Contraseña débil",
          "La contraseña debe tener al menos 6 caracteres."
        );
      } else if (error.code === "auth/network-request-failed") {
        Alert.alert(
          "Error de conexión",
          "Comprueba tu conexión a Internet e inténtalo de nuevo."
        );
      } else if (cuentaCreada) {
        Alert.alert(
          "Registro incompleto",
          "Tu cuenta de Authentication ya existe, pero no hemos podido completar todos los pasos del registro. No vuelvas a registrarte con otro usuario. Inicia sesión y podremos implementar una recuperación de los datos pendientes."
        );
      } else {
        Alert.alert(
          "Error",
          "No se ha podido crear la cuenta. Inténtalo de nuevo."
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

        <Text style={styles.title}>¡Únete a Trady!</Text>

        <Text style={styles.subtitle}>
          Tu comunidad universitaria empieza aquí.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Nombre"
          placeholderTextColor={Colors.textSecondary}
          value={nombre}
          onChangeText={setNombre}
          autoCapitalize="words"
        />

        <TextInput
          style={styles.input}
          placeholder="Apellidos"
          placeholderTextColor={Colors.textSecondary}
          value={apellidos}
          onChangeText={setApellidos}
          autoCapitalize="words"
        />

        <View style={styles.input}>
          <Picker
            selectedValue={degree}
            onValueChange={(value) => setDegree(value)}
            style={{ color: Colors.text }}
          >
            <Picker.Item label="Selecciona tu carrera" value="" />
            <Picker.Item label="Ingeniería Informática" value="COMPUTING" />
            <Picker.Item label="Ingeniería Eléctrica" value="ELECTRICAL" />
            <Picker.Item label="Ingeniería Mecánica" value="MECHANICAL" />
            <Picker.Item
              label="Ingeniería Electrónica Industrial"
              value="ELECTRONICS"
            />
            <Picker.Item label="Química" value="CHEMISTRY" />
            <Picker.Item label="Biología" value="BIOLOGY" />
            <Picker.Item label="Veterinaria" value="VETERINARY" />
          </Picker>
        </View>

        <TextInput
          style={styles.input}
          placeholder="Correo universitario (@uco.es)"
          placeholderTextColor={Colors.textSecondary}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />

        <TextInput
          style={styles.input}
          placeholder="Contraseña"
          placeholderTextColor={Colors.textSecondary}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
        />

        <TextInput
          style={styles.input}
          placeholder="Repite la contraseña"
          placeholderTextColor={Colors.textSecondary}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoCapitalize="none"
        />

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleRegister}
          disabled={loading}
          activeOpacity={0.8}
        >
          {loading ? (
            <ActivityIndicator color={Colors.textLight} />
          ) : (
            <Text style={styles.buttonText}>Crear cuenta</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => navigation.navigate("Login")}
          disabled={loading}
        >
          <Text style={styles.loginText}>
            ¿Ya tienes cuenta? Inicia sesión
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
    backgroundColor: Colors.backgroundLight,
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

  loginText: {
    ...Typography.subheading,
    fontSize: 14,
    color: Colors.primary,
    textAlign: "center",
    marginTop: Spacing.lg,
  },
});