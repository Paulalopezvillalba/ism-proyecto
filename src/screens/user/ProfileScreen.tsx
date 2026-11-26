import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signOut, updatePassword } from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";
import { Picker } from "@react-native-picker/picker";
import { auth, db } from "../../../firebase";
import { useAuth } from "../../context/AuthContext";
import { Colors, Typography, Spacing } from "../../theme";
import type { Degree, User } from "../../types/user";

const DEGREES: { value: Degree; label: string }[] = [
  { value: "COMPUTING", label: "Ingeniería Informática" },
  { value: "ELECTRICAL", label: "Ingeniería Eléctrica" },
  { value: "MECHANICAL", label: "Ingeniería Mecánica" },
  { value: "ELECTRONICS", label: "Ingeniería Electrónica Industrial" },
  { value: "CHEMISTRY", label: "Química" },
  { value: "BIOLOGY", label: "Biología" },
  { value: "VETERINARY", label: "Veterinaria" },
];

const DEGREE_LABELS: Record<string, string> = {
  COMPUTING: "Ingeniería Informática",
  ELECTRICAL: "Ingeniería Eléctrica",
  MECHANICAL: "Ingeniería Mecánica",
  ELECTRONICS: "Ingeniería Electrónica Industrial",
  CHEMISTRY: "Química",
  BIOLOGY: "Biología",
  VETERINARY: "Veterinaria",
};

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { userData, firebaseUser } = useAuth();
  const [profileData, setProfileData] = useState<User | null>(userData);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState(userData?.name ?? "");
  const [lastname, setLastname] = useState(userData?.lastname ?? "");
  const [degree, setDegree] = useState<Degree>(userData?.degree ?? "COMPUTING");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    setProfileData(userData);
    setName(userData?.name ?? "");
    setLastname(userData?.lastname ?? "");
    setDegree(userData?.degree ?? "COMPUTING");
  }, [userData]);

  const startEditing = () => {
    if (!profileData) return;
    setName(profileData.name);
    setLastname(profileData.lastname);
    setDegree(profileData.degree);
    setNewPassword("");
    setConfirmPassword("");
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!profileData || !firebaseUser) return;

    const normalizedName = name.trim();
    const normalizedLastname = lastname.trim();

    if (!normalizedName || !normalizedLastname) {
      Alert.alert("Datos incompletos", "El nombre y los apellidos son obligatorios.");
      return;
    }

    const updatedFields = {
      name: normalizedName,
      lastname: normalizedLastname,
      degree,
    };

    const wantsPasswordChange = newPassword.length > 0 || confirmPassword.length > 0;
    if (wantsPasswordChange) {
      if (newPassword.length < 6) {
        Alert.alert(
          "Contraseña demasiado corta",
          "La nueva contraseña debe tener al menos 6 caracteres."
        );
        return;
      }
      if (newPassword !== confirmPassword) {
        Alert.alert("Error", "Las contraseñas no coinciden.");
        return;
      }
    }

    setIsSaving(true);
    try {
      await updateDoc(doc(db, "users", firebaseUser.uid), updatedFields);
      setProfileData({ ...profileData, ...updatedFields });
      if (wantsPasswordChange) {
        await updatePassword(firebaseUser, newPassword);
      }
      setNewPassword("");
      setConfirmPassword("");
      setIsEditing(false);
      Alert.alert("Perfil actualizado", "Se han guardado tus cambios correctamente.");
    } catch (error: any) {
      console.warn("Error actualizando el perfil:", error);
      if (error?.code === "auth/requires-recent-login") {
        Alert.alert(
          "Sesión expirada para cambiar la contraseña",
          "Los datos del perfil se han guardado, pero para cambiar la contraseña debes cerrar sesión y volver a entrar."
        );
      } else {
        Alert.alert("No se pudo guardar", "Comprueba tu conexión e inténtalo de nuevo.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const initials = `${profileData?.name?.[0] ?? ""}${
    profileData?.lastname?.[0] ?? ""
  }`.toUpperCase();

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
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.xxl },
      ]}
    >
      <Text style={styles.title}>Mi perfil</Text>

      {/* CABECERA CON AVATAR */}
      <View style={styles.headerCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials || "?"}</Text>
        </View>

        <Text style={styles.name}>
          {profileData?.name ?? "—"} {profileData?.lastname ?? ""}
        </Text>
        <Text style={styles.email}>{profileData?.email ?? firebaseUser?.email ?? "—"}</Text>

        {profileData?.degree && (
          <View style={styles.degreeBadge}>
            <Text style={styles.degreeText}>
              {DEGREE_LABELS[profileData.degree] ?? profileData.degree}
            </Text>
          </View>
        )}

        {profileData?.blocked && (
          <View style={styles.blockedBanner}>
            <Ionicons name="lock-closed" size={16} color={Colors.textLight} />
            <Text style={styles.blockedText}>Cuenta bloqueada</Text>
          </View>
        )}
      </View>

      {isEditing && (
        <View style={styles.editCard}>
          <Text style={styles.sectionTitle}>Editar información</Text>

          <Text style={styles.inputLabel}>Nombre</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Nombre"
            autoCapitalize="words"
          />

          <Text style={styles.inputLabel}>Apellidos</Text>
          <TextInput
            style={styles.input}
            value={lastname}
            onChangeText={setLastname}
            placeholder="Apellidos"
            autoCapitalize="words"
          />

          <Text style={styles.inputLabel}>Correo electrónico</Text>
          <TextInput
            style={[styles.input, styles.disabledInput]}
            value={profileData?.email ?? firebaseUser?.email ?? ""}
            editable={false}
          />

          <Text style={styles.inputLabel}>Titulación</Text>
          <View style={styles.pickerContainer}>
            <Picker selectedValue={degree} onValueChange={(value: Degree) => setDegree(value)}>
              {DEGREES.map((item) => (
                <Picker.Item key={item.value} label={item.label} value={item.value} />
              ))}
            </Picker>
          </View>

          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>Contraseña</Text>

          <Text style={styles.inputLabel}>Nueva contraseña</Text>
          <TextInput
            style={styles.input}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="Dejar en blanco para mantener la actual"
            secureTextEntry
            autoCapitalize="none"
          />

          <Text style={styles.inputLabel}>Confirmar nueva contraseña</Text>
          <TextInput
            style={styles.input}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Repite la nueva contraseña"
            secureTextEntry
            autoCapitalize="none"
          />

          <View style={styles.editActions}>
            <TouchableOpacity
              style={[styles.actionButton, styles.cancelButton]}
              onPress={() => setIsEditing(false)}
              disabled={isSaving}
            >
              <Text style={styles.cancelText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionButton, styles.saveButton, isSaving && styles.disabledButton]}
              onPress={handleSave}
              disabled={isSaving}
            >
              <Text style={styles.saveText}>{isSaving ? "Guardando…" : "Guardar"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {!isEditing && (
        <TouchableOpacity
          style={styles.editButton}
          onPress={startEditing}
          disabled={!profileData}
        >
          <Ionicons name="create-outline" size={20} color={Colors.primary} />
          <Text style={styles.editButtonText}>Editar perfil y contraseña</Text>
        </TouchableOpacity>
      )}

      {/* ESTADÍSTICAS */}
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{profileData?.loaned_items?.length ?? 0}</Text>
          <Text style={styles.statLabel}>Préstamos activos</Text>
        </View>

        <View style={styles.statBox}>
          <Text style={styles.statValue}>{profileData?.punishment ?? 0}</Text>
          <Text style={styles.statLabel}>Penalizaciones</Text>
        </View>
      </View>

      {/* CERRAR SESIÓN */}
      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Ionicons name="log-out-outline" size={20} color={Colors.error} />
        <Text style={styles.logoutText}>Cerrar sesión</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },
  container: {
    padding: Spacing.lg,
  },
  title: {
    ...Typography.heading,
    color: Colors.primaryDark,
    fontSize: 24,
    marginBottom: Spacing.lg,
  },
  headerCard: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.xl,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.lg,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  avatarText: {
    ...Typography.heading,
    color: Colors.textLight,
    fontSize: 28,
  },
  name: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 20,
    textAlign: "center",
  },
  email: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
    fontSize: 14,
  },
  degreeBadge: {
    marginTop: Spacing.md,
    backgroundColor: Colors.backgroundLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Spacing.radiusRound,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  degreeText: {
    ...Typography.small,
    color: Colors.primaryDark,
    fontFamily: Typography.button.fontFamily,
  },
  blockedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.error,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Spacing.radiusRound,
    marginTop: Spacing.md,
  },
  blockedText: {
    ...Typography.small,
    color: Colors.textLight,
    fontFamily: Typography.button.fontFamily,
    marginLeft: Spacing.xs,
  },
  editCard: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    marginBottom: Spacing.md,
  },
  inputLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  input: {
    ...Typography.body,
    color: Colors.text,
    backgroundColor: Colors.backgroundLight,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Spacing.radiusMedium,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
  },
  disabledInput: {
    color: Colors.textSecondary,
    opacity: 0.75,
  },
  pickerContainer: {
    backgroundColor: Colors.backgroundLight,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Spacing.radiusMedium,
    marginBottom: Spacing.md,
    overflow: "hidden",
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.md,
  },
  editActions: {
    flexDirection: "row",
    marginTop: Spacing.sm,
  },
  actionButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.md,
    borderRadius: Spacing.radiusMedium,
  },
  cancelButton: {
    backgroundColor: Colors.backgroundLight,
    marginRight: Spacing.xs,
  },
  saveButton: {
    backgroundColor: Colors.primary,
    marginLeft: Spacing.xs,
  },
  disabledButton: {
    opacity: 0.65,
  },
  cancelText: {
    ...Typography.button,
    color: Colors.textSecondary,
  },
  saveText: {
    ...Typography.button,
    color: Colors.textLight,
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.primary,
    padding: Spacing.md,
    borderRadius: Spacing.radiusMedium,
    marginBottom: Spacing.md,
  },
  editButtonText: {
    ...Typography.button,
    color: Colors.primary,
    marginLeft: Spacing.sm,
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.lg,
  },
  statBox: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.lg,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    marginHorizontal: Spacing.xs,
  },
  statValue: {
    ...Typography.heading,
    color: Colors.primary,
    fontSize: 28,
  },
  statLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
    textAlign: "center",
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.error,
    padding: Spacing.md,
    borderRadius: Spacing.radiusMedium,
    marginTop: Spacing.md,
  },
  logoutText: {
    ...Typography.button,
    color: Colors.error,
    marginLeft: Spacing.sm,
  },
});