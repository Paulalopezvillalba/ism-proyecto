import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signOut } from "firebase/auth";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../../../firebase";
import { useAuth } from "../../context/AuthContext";
import {
  changeUserPassword,
  MIN_PASSWORD_LENGTH,
} from "../../services/profileService";
import { Colors, Typography, Spacing } from "../../theme";
import { DEPARTMENT_LABELS } from "../../utils/labels";
import type { ItemDepartment } from "../../types/item";

interface AdminProfile {
  name: string;
  lastname: string;
  email?: string;
  departments?: ItemDepartment[];
}

export default function AdminProfileScreen() {
  const insets = useSafeAreaInsets();
  const { adminData, firebaseUser, refreshProfile } = useAuth();
  const [profileData, setProfileData] = useState<AdminProfile | null>(
    adminData ?? null
  );
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [name, setName] = useState(profileData?.name ?? "");
  const [lastname, setLastname] = useState(profileData?.lastname ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (adminData) {
      setProfileData(adminData);
      setName(adminData.name ?? "");
      setLastname(adminData.lastname ?? "");
      return;
    }

    const fetchAdminFromFirestore = async () => {
      if (!firebaseUser?.uid) return;
      try {
        const snap = await getDoc(doc(db, "admins", firebaseUser.uid));
        if (snap.exists()) {
          const data = snap.data() as AdminProfile;
          setProfileData(data);
          setName(data.name ?? "");
          setLastname(data.lastname ?? "");
        }
      } catch (error) {
        console.warn("Error leyendo perfil del administrador:", error);
      }
    };

    void fetchAdminFromFirestore();
  }, [adminData, firebaseUser]);

  const startEditing = () => {
    setName(profileData?.name ?? "");
    setLastname(profileData?.lastname ?? "");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!firebaseUser) return;

    const normalizedName = name.trim();
    const normalizedLastname = lastname.trim();

    if (!normalizedName || !normalizedLastname) {
      Alert.alert("Datos incompletos", "El nombre y los apellidos son obligatorios.");
      return;
    }

    const wantsPasswordChange =
      currentPassword.length > 0 ||
      newPassword.length > 0 ||
      confirmPassword.length > 0;

    if (wantsPasswordChange) {
      if (!currentPassword) {
        Alert.alert(
          "Falta la contraseña actual",
          "Introduce tu contraseña actual para poder cambiarla."
        );
        return;
      }
      if (newPassword.length < MIN_PASSWORD_LENGTH) {
        Alert.alert(
          "Contraseña demasiado corta",
          `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`
        );
        return;
      }
      if (newPassword !== confirmPassword) {
        Alert.alert("Error", "Las contraseñas no coinciden.");
        return;
      }
      if (newPassword === currentPassword) {
        Alert.alert(
          "Sin cambios",
          "La nueva contraseña debe ser distinta de la actual."
        );
        return;
      }
    }

    const updatedFields = {
      name: normalizedName,
      lastname: normalizedLastname,
    };

    setIsSaving(true);
    try {
      await updateDoc(doc(db, "admins", firebaseUser.uid), updatedFields);
      setProfileData((prev) => ({
        ...(prev ?? { name: "", lastname: "" }),
        ...updatedFields,
      }));
      await refreshProfile();

      if (wantsPasswordChange) {
        await changeUserPassword(currentPassword, newPassword);
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setIsEditing(false);
      Alert.alert("Perfil actualizado", "Se han guardado tus cambios correctamente.");
    } catch (error: any) {
      console.warn("Error actualizando perfil de administrador:", error);
      if (
        error?.code === "auth/invalid-credential" ||
        error?.code === "auth/wrong-password"
      ) {
        Alert.alert(
          "Contraseña actual incorrecta",
          "Nombre y apellidos guardados, pero la contraseña actual no es correcta."
        );
      } else if (error?.code === "auth/weak-password") {
        Alert.alert("Contraseña débil", "Elige una contraseña más segura.");
      } else if (error?.code === "permission-denied") {
        Alert.alert(
          "Sin permiso",
          "No tienes permiso para modificar estos datos en la base de datos."
        );
      } else {
        Alert.alert(
          "No se pudo guardar",
          "Comprueba tu conexión e inténtalo de nuevo."
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  const initials = `${profileData?.name?.[0] ?? ""}${
    profileData?.lastname?.[0] ?? ""
  }`.toUpperCase();

  const departmentList = (profileData?.departments ?? []).map((code) => ({
    code,
    label: DEPARTMENT_LABELS[code] ?? code,
  }));
  const departmentsText = departmentList.map((d) => d.label).join(", ");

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
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.xxl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Perfil de administrador</Text>

        {/* CABECERA CON AVATAR */}
        <View style={styles.headerCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials || "A"}</Text>
          </View>

          <Text style={styles.name}>
            {profileData?.name ?? "—"} {profileData?.lastname ?? ""}
          </Text>
          <Text style={styles.email}>
            {profileData?.email ?? firebaseUser?.email ?? "—"}
          </Text>

          <View style={styles.badgesRow}>
            <View style={styles.roleBadge}>
              <Ionicons
                name="shield-checkmark-outline"
                size={14}
                color={Colors.primary}
              />
              <Text style={styles.roleText}>Administrador</Text>
            </View>
          </View>

          {departmentList.length > 0 && (
            <View style={styles.departmentsRow}>
              {departmentList.map((d) => (
                <View key={d.code} style={styles.departmentBadge}>
                  <Text style={styles.departmentText}>{d.label}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* FORMULARIO DE EDICIÓN */}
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

            <Text style={styles.inputLabel}>Correo electrónico (no editable)</Text>
            <TextInput
              style={[styles.input, styles.disabledInput]}
              value={profileData?.email ?? firebaseUser?.email ?? ""}
              editable={false}
            />

            <Text style={styles.inputLabel}>Departamentos (no editable)</Text>
            <TextInput
              style={[styles.input, styles.disabledInput]}
              value={departmentsText || "Sin departamento asignado"}
              editable={false}
            />

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>Contraseña</Text>
            <Text style={styles.passwordHint}>
              Déjalo en blanco si no quieres cambiarla (mínimo 6 caracteres).
            </Text>

            <Text style={styles.inputLabel}>Contraseña actual</Text>
            <TextInput
              style={styles.input}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              textContentType="none"
            />

            <Text style={styles.inputLabel}>Nueva contraseña</Text>
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              textContentType="none"
            />

            <Text style={styles.inputLabel}>Confirmar nueva contraseña</Text>
            <TextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              textContentType="none"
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
                style={[
                  styles.actionButton,
                  styles.saveButton,
                  isSaving && styles.disabledButton,
                ]}
                onPress={handleSave}
                disabled={isSaving}
              >
                <Text style={styles.saveText}>
                  {isSaving ? "Guardando…" : "Guardar"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {!isEditing && (
          <TouchableOpacity style={styles.editButton} onPress={startEditing}>
            <Ionicons name="create-outline" size={20} color={Colors.primary} />
            <Text style={styles.editButtonText}>Editar perfil y contraseña</Text>
          </TouchableOpacity>
        )}

        {/* CERRAR SESIÓN */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={Colors.error} />
          <Text style={styles.logoutText}>Cerrar sesión</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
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
  badgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: Spacing.xs,
    marginTop: Spacing.md,
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.backgroundLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Spacing.radiusRound,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  roleText: {
    ...Typography.small,
    color: Colors.primary,
    fontFamily: Typography.button.fontFamily,
    marginLeft: 4,
  },
  departmentsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: Spacing.sm,
    marginTop: Spacing.md,
    width: "100%",
  },
  departmentBadge: {
    backgroundColor: Colors.backgroundLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Spacing.radiusRound,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  departmentText: {
    ...Typography.small,
    color: Colors.primaryDark,
    fontFamily: Typography.button.fontFamily,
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
    marginBottom: Spacing.sm,
  },
  passwordHint: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
    marginTop: -Spacing.xs,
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
    opacity: 0.7,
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