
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
} from "react-native";

import {
  createUserWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";

import { auth } from "../../../firebase";

export default function RegisterScreen({ navigation }: any) {
  const [nombre, setNombre] = useState("");
  const [apellidos, setApellidos] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    const correo = email.trim().toLowerCase();

    // Comprobar campos vacíos
    if (!nombre.trim() || !apellidos.trim() || !correo ||
        !password || !confirmPassword) {
      Alert.alert("Error", "Completa todos los campos.");
      return;
    }

    // Comprobar dominio universitario
    if (!/^[^@\s]+@uco\.es$/i.test(correo)) {
      Alert.alert(
        "Correo no válido",
        "Para registrarte en Trady necesitas un correo de la Universidad de Córdoba (@uco.es)."
      );
      return;
    }

    // Comprobar contraseñas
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

    try {
      setLoading(true);

      const credential = await createUserWithEmailAndPassword(
        auth,
        correo,
        password
      );

      await updateProfile(credential.user, {
        displayName: `${nombre.trim()} ${apellidos.trim()}`,
      });

      Alert.alert(
        "¡Bienvenida a Trady!",
        "Tu cuenta se ha creado correctamente."
      );

    } catch (error: any) {
      if (error.code === "auth/email-already-in-use") {
        Alert.alert("Error", "Este correo ya está registrado.");
      } else if (error.code === "auth/invalid-email") {
        Alert.alert("Error", "El correo electrónico no es válido.");
      } else if (error.code === "auth/weak-password") {
        Alert.alert("Error", "La contraseña es demasiado débil.");
      } else {
        Alert.alert("Error", "No se ha podido crear la cuenta.");
        console.log(error);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.logo}>Trady</Text>

      <Text style={styles.title}>¡Únete a Trady!</Text>

      <Text style={styles.subtitle}>
        Tu comunidad universitaria empieza aquí.
      </Text>

      <TextInput
        style={styles.input}
        placeholder="Nombre"
        value={nombre}
        onChangeText={setNombre}
      />

      <TextInput
        style={styles.input}
        placeholder="Apellidos"
        value={apellidos}
        onChangeText={setApellidos}
      />

      <TextInput
        style={styles.input}
        placeholder="Correo universitario (@uco.es)"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />

      <TextInput
        style={styles.input}
        placeholder="Contraseña"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />

      <TextInput
        style={styles.input}
        placeholder="Repite la contraseña"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        secureTextEntry
      />

      <TouchableOpacity
        style={styles.button}
        onPress={handleRegister}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Crear cuenta</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => navigation.navigate("Login")}
      >
        <Text style={styles.loginText}>
          ¿Ya tienes cuenta? Inicia sesión
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: "#F8F5FF",
    justifyContent: "center",
    padding: 25,
  },
  logo: {
    fontSize: 42,
    fontWeight: "bold",
    color: "#7652A8",
    textAlign: "center",
    marginBottom: 15,
  },
  title: {
    fontSize: 27,
    fontWeight: "bold",
    textAlign: "center",
    color: "#302344",
  },
  subtitle: {
    fontSize: 15,
    textAlign: "center",
    color: "#777",
    marginBottom: 30,
    marginTop: 8,
  },
  input: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: "#E4DCEC",
    fontSize: 15,
  },
  button: {
    backgroundColor: "#7652A8",
    padding: 17,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 10,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "bold",
    fontSize: 17,
  },
  loginText: {
    color: "#7652A8",
    textAlign: "center",
    marginTop: 25,
    fontWeight: "600",
  },
});
