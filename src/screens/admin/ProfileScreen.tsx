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
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { CompositeNavigationProp } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { signOut, updatePassword } from "firebase/auth";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../../../firebase";
import { useAuth } from "../../context/AuthContext";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import { Colors, Typography, Spacing } from "../../theme";
import { DEPARTMENT_LABELS } from "../../utils/labels";
import type { ItemDepartment } from "../../types/item";

interface AdminProfile {
  name: string;
  lastname: string;
  email?: string;
  departments?: ItemDepartment[];
}

type ProfileNavigation = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, "Profile">,
  NativeStackNavigationProp<MainStackParamList>
>;

export default function AdminProfileScreen() {
  const navigation = useNavigation<ProfileNavigation>();
  const insets = useSafeAreaInsets();
  const { adminData, firebaseUser } = useAuth();
  const [profileData, setProfileData] = useState<AdminProfile | null>(
    adminData ?? null
  );
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [name, setName] = useState(profileData?.name ?? "");
  const [lastname, setLastname] = useState(profileData?.lastname ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (adminData) {
      const data = adminData;
      setProfileData(data);
      setName(data.name ?? "");
      setLastname(data.lastname ?? "");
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

    fetchAdminFromFirestore();
  }, [adminData, firebaseUser]);

  const startEditing = () => {
    setName(profileData?.name ?? "");
    setLastname(profileData?.lastname ?? "");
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
      newPassword.length > 0 || confirmPassword.length > 0;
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

    const updatedFields = {
      name: normalizedName,
      lastname: normalizedLastname,
    };

    setIsSaving(true);
    try {
      await updateDoc(doc(db, "admins", firebaseUser.uid), updatedFields);

      if (wantsPasswordChange) {
        await updatePassword(firebaseUser, newPassword);
      }

      setProfileData((prev) => ({
        ...(prev ?? { name: "", lastname: "" }),
        ...updatedFields,
      }));
      setNewPassword("");
      setConfirmPassword("");
      setIsEditing(false);
      Alert.alert("Perfil actualizado", "Se han guardado tus cambios correctamente.");
    } catch (error: any) {
      console.warn("Error actualizando perfil de administrador:", error);
      if (error?.code === "auth/requires-recent-login") {
        Alert.alert(
          "Sesión expirada para cambio de clave",
          "Nombre y apellidos guardados, pero para cambiar la contraseña debes cerrar sesión y volver a entrar."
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
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + Spacing.xxl },
      ]}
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

      {/* INVENTARIO */}
      {!isEditing && (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Inventario</Text>
          <Text style={styles.sectionText}>
            Los artículos que crees se guardan en la base de datos y los
            usuarios con acceso a su carrera los verán en el catálogo.
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => navigation.navigate("ItemForm")}
          >
            <Ionicons
              name="add-circle-outline"
              size={20}
              color={Colors.textLight}
            />
            <Text style={styles.primaryButtonText}>Añadir artículo</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => navigation.navigate("Catalog")}
          >
            <Text style={styles.secondaryButtonText}>Ver inventario</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* USUARIOS */}
      {!isEditing && (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Usuarios</Text>
          <Text style={styles.sectionText}>
            Consulta los usuarios registrados y gestiona sus penalizaciones. A
            las 3 penalizaciones, la cuenta se bloquea automáticamente.
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => navigation.navigate("Users")}
          >
            <Ionicons name="people-outline" size={20} color={Colors.textLight} />
            <Text style={styles.primaryButtonText}>Gestionar usuarios</Text>
          </TouchableOpacity>
        </View>
      )}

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
  sectionText: {
    ...Typography.body,
    color: Colors.textSecondary,
    fontSize: 14,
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
  sectionCard: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.primary,
    padding: Spacing.md,
    borderRadius: Spacing.radiusMedium,
  },
  primaryButtonText: {
    ...Typography.button,
    color: Colors.textLight,
    marginLeft: Spacing.sm,
  },
  secondaryButton: {
    alignItems: "center",
    padding: Spacing.md,
    marginTop: Spacing.xs,
  },
  secondaryButtonText: {
    ...Typography.button,
    color: Colors.primary,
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