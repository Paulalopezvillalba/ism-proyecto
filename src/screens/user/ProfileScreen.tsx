import React, { useEffect, useMemo, useState } from "react";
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
import { doc, updateDoc } from "firebase/firestore";
import { Picker } from "@react-native-picker/picker";
import { auth, db } from "../../../firebase";
import { useAuth } from "../../context/AuthContext";
import { useUserLoans } from "../../hooks/useUserLoans";
import {
  changeUserPassword,
  MIN_PASSWORD_LENGTH,
} from "../../services/profileService";
import { PUNISHMENT_BLOCK_THRESHOLD } from "../../services/usersService";
import { isLoanActive } from "../../utils/loans";
import { DEGREE_LABELS } from "../../utils/labels";
import { Colors, Typography, Spacing } from "../../theme";
import type { Degree, User } from "../../types/user";

const ALL_DEGREES = Object.keys(DEGREE_LABELS) as Degree[];

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { userData, firebaseUser, refreshProfile } = useAuth();
  const { loans } = useUserLoans(userData?.id);

  const [profileData, setProfileData] = useState<User | null>(userData);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [name, setName] = useState(userData?.name ?? "");
  const [lastname, setLastname] = useState(userData?.lastname ?? "");
  const [degree, setDegree] = useState<Degree>(userData?.degree ?? "COMPUTING");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    setProfileData(userData);
    setName(userData?.name ?? "");
    setLastname(userData?.lastname ?? "");
    setDegree(userData?.degree ?? "COMPUTING");
  }, [userData]);

  const activeLoansCount = useMemo(
    () => loans.filter(isLoanActive).length,
    [loans]
  );

  const startEditing = () => {
    if (!profileData) return;
    setName(profileData.name);
    setLastname(profileData.lastname);
    setDegree(profileData.degree);
    setCurrentPassword("");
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

    setIsSaving(true);
    try {
      await updateDoc(doc(db, "users", firebaseUser.uid), updatedFields);
      setProfileData({ ...profileData, ...updatedFields });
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
      console.warn("Error actualizando el perfil:", error);
      if (
        error?.code === "auth/invalid-credential" ||
        error?.code === "auth/wrong-password"
      ) {
        Alert.alert(
          "Contraseña actual incorrecta",
          "Los datos del perfil se han guardado, pero la contraseña actual no es correcta."
        );
      } else if (error?.code === "auth/weak-password") {
        Alert.alert("Contraseña débil", "Elige una contraseña más segura.");
      } else if (error?.code === "permission-denied") {
        Alert.alert(
          "Sin permiso",
          "No tienes permiso para modificar estos datos en la base de datos."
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

  const punishment = profileData?.punishment ?? 0;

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
        <Text style={styles.title}>Mi perfil</Text>

        {/* CABECERA CON AVATAR */}
        <View style={styles.headerCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials || "?"}</Text>
          </View>

          <Text style={styles.name}>
            {profileData?.name ?? "—"} {profileData?.lastname ?? ""}
          </Text>
          <Text style={styles.email}>
            {profileData?.email ?? firebaseUser?.email ?? "—"}
          </Text>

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
              <Picker
                selectedValue={degree}
                onValueChange={(value: Degree) => setDegree(value)}
              >
                {ALL_DEGREES.map((deg) => (
                  <Picker.Item key={deg} label={DEGREE_LABELS[deg]} value={deg} />
                ))}
              </Picker>
            </View>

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
            <Text style={styles.statValue}>{activeLoansCount}</Text>
            <Text style={styles.statLabel}>Préstamos activos</Text>
          </View>

          <View style={styles.statBox}>
            <Text
              style={[
                styles.statValue,
                punishment > 0 && {
                  color:
                    punishment >= PUNISHMENT_BLOCK_THRESHOLD
                      ? Colors.error
                      : Colors.warning,
                },
              ]}
            >
              {punishment} / {PUNISHMENT_BLOCK_THRESHOLD}
            </Text>
            <Text style={styles.statLabel}>Penalizaciones</Text>
          </View>
        </View>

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