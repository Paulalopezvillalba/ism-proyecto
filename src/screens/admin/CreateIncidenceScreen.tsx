import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { doc, getDoc } from "firebase/firestore";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { useAuth } from "../../context/AuthContext";
import { createIncidence } from "../../services/incidencesService";
import { db } from "../../../firebase";
import type { IncidenceType } from "../../types/incidence";
import type { Item } from "../../types/item";
import type { Loan } from "../../types/loan";
import type { Return } from "../../types/return";
import type { User } from "../../types/user";
import { Colors, Typography, Spacing } from "../../theme";

type Props = NativeStackScreenProps<MainStackParamList, "CreateIncidence">;

interface ScreenData {
  returnRecord: Return;
  loan: Loan;
  item: Item;
  user: User | null;
}

const TYPE_OPTIONS: { value: IncidenceType; label: string; description: string }[] = [
  { value: "DAMAGE", label: "Daño", description: "Golpes, arañazos, roturas…" },
  { value: "MISUSE", label: "Mal uso", description: "Uso indebido del material." },
];

export default function CreateIncidenceScreen({ navigation, route }: Props) {
  const { returnId } = route.params;
  const { firebaseUser } = useAuth();

  const [data, setData] = useState<ScreenData | null>(null);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState<IncidenceType>("DAMAGE");
  const [description, setDescription] = useState("");
  const [applyPunishment, setApplyPunishment] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const returnSnap = await getDoc(doc(db, "returns", returnId));
        if (!returnSnap.exists()) throw new Error("La devolución no existe.");
        const returnRecord: Return = {
          ...(returnSnap.data() as Omit<Return, "id">),
          id: returnSnap.id,
        };

        const loanSnap = await getDoc(doc(db, "loans", returnRecord.id_loan));
        if (!loanSnap.exists()) throw new Error("El préstamo no existe.");
        const loan: Loan = {
          ...(loanSnap.data() as Omit<Loan, "id">),
          id: loanSnap.id,
        };

        const [itemSnap, userSnap] = await Promise.all([
          getDoc(doc(db, "items", loan.id_item)),
          getDoc(doc(db, "users", loan.id_user)),
        ]);

        if (!itemSnap.exists()) throw new Error("El artículo no existe.");
        const item: Item = {
          ...(itemSnap.data() as Omit<Item, "id">),
          id: itemSnap.id,
        };
        const user: User | null = userSnap.exists()
          ? { ...(userSnap.data() as Omit<User, "id">), id: userSnap.id }
          : null;

        if (active) setData({ returnRecord, loan, item, user });
      } catch (e: any) {
        console.warn("Error cargando datos de la incidencia:", e);
        if (active) {
          Alert.alert(
            "No se pudo cargar",
            e?.message ?? "Inténtalo de nuevo.",
            [{ text: "Volver", onPress: () => navigation.goBack() }]
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [returnId, navigation]);

  const handleSave = useCallback(async () => {
    if (!data || !firebaseUser?.uid || saving) return;

    if (description.trim().length < 10) {
      Alert.alert(
        "Descripción demasiado corta",
        "Describe brevemente lo que has visto (mínimo 10 caracteres)."
      );
      return;
    }

    try {
      setSaving(true);
      await createIncidence({
        returnId,
        type,
        description,
        applyPunishment,
        adminId: firebaseUser.uid,
      });
      Alert.alert(
        "Incidencia creada",
        applyPunishment && data.user
          ? `La devolución se ha registrado con incidencia y se ha sumado 1 penalización al alumno (total: ${(data.user.punishment ?? 0) + 1}).`
          : "La devolución se ha registrado con incidencia.",
        [{ text: "Aceptar", onPress: () => navigation.goBack() }]
      );
    } catch (e: any) {
      console.warn("Error creando incidencia:", e);
      Alert.alert(
        "No se pudo crear",
        e?.message ?? "Inténtalo de nuevo."
      );
    } finally {
      setSaving(false);
    }
  }, [data, firebaseUser, saving, description, type, applyPunishment, returnId, navigation]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>No se han podido cargar los datos.</Text>
      </View>
    );
  }

  const { item, user } = data;
  const userName = user ? `${user.name} ${user.lastname}` : "Usuario no encontrado";
  const newPunishment = (user?.punishment ?? 0) + 1;
  const willBlock = applyPunishment && newPunishment >= 3;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: Colors.backgroundLight }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        {/* CABECERA */}
        <View style={styles.card}>
          <Text style={styles.label}>Material</Text>
          <Text style={styles.value}>{item.name}</Text>
          <Text style={styles.label}>Alumno</Text>
          <Text style={styles.value}>{userName}</Text>
        </View>

        {/* TIPO */}
        <Text style={styles.sectionTitle}>Tipo de incidencia *</Text>
        <View style={styles.typesGroup}>
          {TYPE_OPTIONS.map((opt) => {
            const active = type === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                style={[styles.typeOption, active && styles.typeOptionActive]}
                onPress={() => setType(opt.value)}
              >
                <View style={[styles.radio, active && styles.radioActive]}>
                  {active && <View style={styles.radioDot} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.typeLabel, active && styles.typeLabelActive]}>
                    {opt.label}
                  </Text>
                  <Text style={styles.typeDescription}>{opt.description}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* DESCRIPCIÓN */}
        <Text style={styles.sectionTitle}>Descripción *</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={description}
          onChangeText={setDescription}
          placeholder="Describe lo que has visto: estado del material, daños visibles, comportamiento del alumno…"
          placeholderTextColor={Colors.textSecondary}
          multiline
          textAlignVertical="top"
        />
        <Text style={styles.hint}>
          {description.trim().length} / 10 caracteres mínimos
        </Text>

        {/* PENALIZACIÓN */}
        <TouchableOpacity
          style={styles.checkRow}
          onPress={() => setApplyPunishment((v) => !v)}
        >
          <View style={[styles.checkbox, applyPunishment && styles.checkboxActive]}>
            {applyPunishment && (
              <Ionicons name="checkmark" size={16} color={Colors.textLight} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.checkLabel}>Aplicar una penalización al alumno</Text>
            <Text style={styles.checkHint}>
              {user
                ? `Actual: ${user.punishment ?? 0} → ${newPunishment}${willBlock ? " (quedará bloqueado)" : ""}`
                : "Usuario no encontrado"}
            </Text>
          </View>
        </TouchableOpacity>

        {willBlock && (
          <View style={styles.warningRow}>
            <Ionicons name="warning" size={16} color={Colors.error} />
            <Text style={styles.warningText}>
              Con esta penalización, el alumno quedará bloqueado al llegar a 3.
            </Text>
          </View>
        )}

        {/* BOTONES */}
        <TouchableOpacity
          style={[styles.primaryButton, saving && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color={Colors.textLight} />
          ) : (
            <Text style={styles.primaryButtonText}>Crear incidencia</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => navigation.goBack()}
          disabled={saving}
        >
          <Text style={styles.secondaryButtonText}>Cancelar</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.backgroundLight,
    padding: Spacing.lg,
  },
  muted: { ...Typography.body, color: Colors.textSecondary },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  label: { ...Typography.small, color: Colors.textSecondary, marginTop: Spacing.xs },
  value: { ...Typography.subheading, color: Colors.primaryDark, fontSize: 16 },
  sectionTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 15,
    marginBottom: Spacing.sm,
    marginTop: Spacing.md,
  },
  typesGroup: { marginBottom: Spacing.sm },
  typeOption: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  typeOptionActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.backgroundLight,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.border,
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.md,
  },
  radioActive: { borderColor: Colors.primary },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.primary,
  },
  typeLabel: { ...Typography.subheading, color: Colors.primaryDark, fontSize: 15 },
  typeLabelActive: { color: Colors.primary },
  typeDescription: { ...Typography.small, color: Colors.textSecondary, marginTop: 2 },
  input: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    fontFamily: Typography.body.fontFamily,
    fontSize: Typography.body.fontSize,
    color: Colors.text,
  },
  textArea: { minHeight: 110 },
  hint: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
    textAlign: "right",
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginTop: Spacing.lg,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: Spacing.radiusSmall,
    borderWidth: 2,
    borderColor: Colors.border,
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.md,
  },
  checkboxActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  checkLabel: { ...Typography.body, color: Colors.primaryDark, fontSize: 14 },
  checkHint: { ...Typography.small, color: Colors.textSecondary, marginTop: 2 },
  warningRow: { flexDirection: "row", alignItems: "center", marginTop: Spacing.sm },
  warningText: {
    ...Typography.small,
    color: Colors.error,
    marginLeft: Spacing.sm,
    flex: 1,
  },
  primaryButton: {
    backgroundColor: Colors.warning,
    padding: Spacing.md,
    borderRadius: Spacing.radiusMedium,
    alignItems: "center",
    marginTop: Spacing.xl,
  },
  primaryButtonText: { ...Typography.button, color: Colors.textLight },
  secondaryButton: {
    padding: Spacing.md,
    borderRadius: Spacing.radiusMedium,
    alignItems: "center",
    marginTop: Spacing.sm,
  },
  secondaryButtonText: { ...Typography.button, color: Colors.textSecondary },
});