import React, { useCallback, useState } from "react";
import {
  ActivityIndicator, Alert, ScrollView, StyleSheet,
  Text, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { useAuth } from "../../context/AuthContext";
import {
  getUserById, updateUserPunishment, PUNISHMENT_BLOCK_THRESHOLD,
} from "../../services/usersService";
import type { User, Degree } from "../../types/user";
import type { ItemDepartment } from "../../types/item";
import { DEGREE_LABELS } from "../../utils/labels";
import { Colors, Typography, Spacing } from "../../theme";

type Props = NativeStackScreenProps<MainStackParamList, "UserDetail">;

const MAX_PUNISHMENT = 99;

/**
 * Mapeo carreras ↔ departamentos. DEBE coincidir con la función
 * degreeBelongsToAdmin() de las reglas de Firestore.
 */
function degreeBelongsToAdmin(
  degree: Degree,
  departments: ItemDepartment[]
): boolean {
  return (
    (degree === "COMPUTING" && departments.includes("COMPUTING")) ||
    (degree === "CHEMISTRY" && departments.includes("CHEMISTRY")) ||
    (degree === "BIOLOGY" && departments.includes("CHEMISTRY")) ||
    (degree === "VETERINARY" && departments.includes("CHEMISTRY")) ||
    (degree === "ELECTRICAL" && departments.includes("INDUSTRIAL")) ||
    (degree === "MECHANICAL" && departments.includes("INDUSTRIAL")) ||
    (degree === "ELECTRONICS" && departments.includes("INDUSTRIAL")) ||
    departments.includes("LIBRARY")
  );
}

export default function UserDetailScreen({ route }: Props) {
  const { userId } = route.params;
  const { adminData } = useAuth();
  const [user, setUser] = useState<User | null>(null);
  const [punishment, setPunishment] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const data = await getUserById(userId);
          if (active) {
            setUser(data);
            setPunishment(data?.punishment ?? 0);
          }
        } catch (e) {
          console.warn("Error cargando usuario:", e);
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [userId])
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>El usuario no existe o no tienes acceso.</Text>
      </View>
    );
  }

  const canEdit = adminData
    ? degreeBelongsToAdmin(user.degree, adminData.departments)
    : false;

  const dirty = punishment !== user.punishment;
  const willBeBlocked = punishment >= PUNISHMENT_BLOCK_THRESHOLD;
  const controlsDisabled = saving || !canEdit;

  const inc = () => {
    if (!canEdit) return;
    setPunishment((p) => Math.min(MAX_PUNISHMENT, p + 1));
  };
  const dec = () => {
    if (!canEdit) return;
    setPunishment((p) => Math.max(0, p - 1));
  };

  const handleSave = async () => {
    if (!canEdit || saving || !dirty) return;
    try {
      setSaving(true);
      await updateUserPunishment(user.id, punishment);
      setUser({ ...user, punishment, blocked: willBeBlocked });
      Alert.alert(
        "Guardado",
        willBeBlocked
          ? "El usuario ha quedado bloqueado por acumular 3 o más penalizaciones."
          : "Penalizaciones actualizadas."
      );
    } catch (e: any) {
      console.warn("Error guardando:", e);
      if (e?.code === "permission-denied") {
        Alert.alert(
          "Sin permisos",
          "Este alumno pertenece a un departamento que no gestionas."
        );
      } else {
        Alert.alert("Error", "No se han podido guardar los cambios.");
      }
    } finally {
      setSaving(false);
    }
  };

  const initials = `${user.name[0] ?? ""}${user.lastname[0] ?? ""}`.toUpperCase();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* CABECERA */}
      <View style={styles.header}>
        <View style={[styles.avatar, user.blocked && styles.avatarBlocked]}>
          <Text style={styles.avatarText}>{initials || "?"}</Text>
        </View>
        <Text style={styles.name}>
          {user.name} {user.lastname}
        </Text>
        <Text style={styles.email}>{user.email}</Text>
        <View style={styles.badgesRow}>
          <View style={styles.degreeBadge}>
            <Text style={styles.degreeText}>
              {DEGREE_LABELS[user.degree] ?? user.degree}
            </Text>
          </View>
          {user.blocked && (
            <View style={styles.blockedBadge}>
              <Ionicons name="lock-closed" size={12} color={Colors.textLight} />
              <Text style={styles.blockedText}>Bloqueado</Text>
            </View>
          )}
        </View>
      </View>

      {/* AVISO: fuera de ámbito */}
      {!canEdit && (
        <View style={styles.infoBox}>
          <Ionicons
            name="information-circle"
            size={18}
            color={Colors.warning}
          />
          <Text style={styles.infoText}>
            Este alumno pertenece a un departamento que no gestionas. Solo
            puedes consultar su información.
          </Text>
        </View>
      )}

      {/* PENALIZACIONES */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Penalizaciones</Text>
        <Text style={styles.description}>
          Con {PUNISHMENT_BLOCK_THRESHOLD} o más penalizaciones, el usuario queda
          bloqueado automáticamente y no podrá solicitar préstamos.
        </Text>

        <View style={styles.counterRow}>
          <TouchableOpacity
            style={[
              styles.counterButton,
              (punishment === 0 || controlsDisabled) && styles.counterButtonDisabled,
            ]}
            onPress={dec}
            disabled={punishment === 0 || controlsDisabled}
          >
            <Ionicons
              name="remove"
              size={24}
              color={
                punishment === 0 || controlsDisabled
                  ? Colors.textSecondary
                  : Colors.primary
              }
            />
          </TouchableOpacity>

          <View style={styles.counterValueBox}>
            <Text style={styles.counterValue}>{punishment}</Text>
            <Text style={styles.counterLabel}>
              {punishment === 1 ? "penalización" : "penalizaciones"}
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.counterButton,
              (punishment >= MAX_PUNISHMENT || controlsDisabled) &&
                styles.counterButtonDisabled,
            ]}
            onPress={inc}
            disabled={punishment >= MAX_PUNISHMENT || controlsDisabled}
          >
            <Ionicons
              name="add"
              size={24}
              color={
                punishment >= MAX_PUNISHMENT || controlsDisabled
                  ? Colors.textSecondary
                  : Colors.primary
              }
            />
          </TouchableOpacity>
        </View>

        {willBeBlocked && canEdit && (
          <View style={styles.warningRow}>
            <Ionicons name="warning" size={16} color={Colors.error} />
            <Text style={styles.warningText}>
              Con {punishment} penalizaciones, el usuario quedará bloqueado.
            </Text>
          </View>
        )}

        {dirty && canEdit && (
          <TouchableOpacity
            style={[styles.saveButton, saving && { opacity: 0.6 }]}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={Colors.textLight} />
            ) : (
              <Text style={styles.saveButtonText}>Guardar cambios</Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* INFORMACIÓN */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Información</Text>
        <Row label="Carrera" value={DEGREE_LABELS[user.degree] ?? user.degree} />
        <Row label="Préstamos activos" value={String(user.loaned_items.length)} />
        <Row label="Estado" value={user.blocked ? "Bloqueado" : "Activo"} />
      </View>
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
    backgroundColor: Colors.backgroundLight,
    flexGrow: 1,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.backgroundLight,
    padding: Spacing.lg,
  },
  muted: { ...Typography.body, color: Colors.textSecondary },
  header: { alignItems: "center", marginBottom: Spacing.lg },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  avatarBlocked: { backgroundColor: Colors.error },
  avatarText: { ...Typography.heading, color: Colors.textLight, fontSize: 28 },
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
    marginTop: Spacing.md,
    gap: Spacing.xs,
  },
  degreeBadge: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Spacing.radiusRound,
  },
  degreeText: {
    ...Typography.small,
    color: Colors.primaryDark,
    fontFamily: Typography.button.fontFamily,
  },
  blockedBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.error,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Spacing.radiusRound,
  },
  blockedText: {
    ...Typography.small,
    color: Colors.textLight,
    fontFamily: Typography.button.fontFamily,
    marginLeft: 4,
  },
  infoBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.warning,
    borderRadius: Spacing.radiusMedium,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  infoText: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginLeft: Spacing.sm,
    flex: 1,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    marginBottom: Spacing.sm,
  },
  description: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  counterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginVertical: Spacing.md,
  },
  counterButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.surface,
  },
  counterButtonDisabled: { borderColor: Colors.border },
  counterValueBox: {
    alignItems: "center",
    marginHorizontal: Spacing.xl,
    minWidth: 100,
  },
  counterValue: {
    ...Typography.heading,
    color: Colors.primaryDark,
    fontSize: 40,
  },
  counterLabel: { ...Typography.small, color: Colors.textSecondary },
  warningRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.sm,
  },
  warningText: {
    ...Typography.small,
    color: Colors.error,
    marginLeft: Spacing.sm,
    flex: 1,
  },
  saveButton: {
    backgroundColor: Colors.primary,
    padding: Spacing.md,
    borderRadius: Spacing.radiusMedium,
    alignItems: "center",
    marginTop: Spacing.md,
  },
  saveButtonText: { ...Typography.button, color: Colors.textLight },
  row: {
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  label: { ...Typography.small, color: Colors.textSecondary },
  value: { ...Typography.body, color: Colors.text },
});