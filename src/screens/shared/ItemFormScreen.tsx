import React, { useEffect, useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, Switch, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { useAuth } from "../../context/AuthContext";
import { createItem, getItemById, updateItem } from "../../services/itemsService";
import type { ItemDepartment, ItemType } from "../../types/item";
import type { Degree } from "../../types/user";
import { DEGREE_LABELS, DEPARTMENT_LABELS, TYPE_LABELS } from "../../utils/labels";
import { Colors, Typography, Spacing } from "../../theme";

type Props = NativeStackScreenProps<MainStackParamList, "ItemForm">;

const ALL_TYPES = Object.keys(TYPE_LABELS) as ItemType[];
const ALL_DEGREES = Object.keys(DEGREE_LABELS) as Degree[];

export default function ItemFormScreen({ navigation, route }: Props) {
  const itemId = route.params?.itemId;
  const { adminData } = useAuth();
  const departments = adminData?.departments ?? [];

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [department, setDepartment] = useState<ItemDepartment | "">(departments[0] ?? "");
  const [type, setType] = useState<ItemType>("LAPTOP");
  const [daysLimit, setDaysLimit] = useState("7");
  const [exclusive, setExclusive] = useState(false);
  const [degrees, setDegrees] = useState<Degree[]>([]);
  const [loadingItem, setLoadingItem] = useState(!!itemId);
  const [saving, setSaving] = useState(false);

  // Modo edición: precargar datos
  useEffect(() => {
    if (!itemId) return;
    (async () => {
      try {
        const item = await getItemById(itemId);
        if (item) {
          setName(item.name);
          setDescription(item.description);
          setDepartment(item.department);
          setType(item.type);
          setDaysLimit(String(item.num_days_limit));
          setExclusive(item.exclusive);
          setDegrees(item.exclusive_degrees);
        }
      } catch (e) {
        console.warn("Error cargando artículo:", e);
      } finally {
        setLoadingItem(false);
      }
    })();
  }, [itemId]);

  const toggleDegree = (d: Degree) =>
    setDegrees((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const handleSave = async () => {
    if (saving || !adminData) return;

    const days = Number(daysLimit);
    if (!name.trim()) return Alert.alert("Falta el nombre", "Escribe el nombre del artículo.");
    if (!department) return Alert.alert("Falta el departamento", "Selecciona un departamento.");
    if (!Number.isInteger(days) || days < 1 || days > 365)
      return Alert.alert("Plazo no válido", "Introduce un número de días entre 1 y 365.");
    if (exclusive && degrees.length === 0)
      return Alert.alert("Falta la carrera", "Selecciona al menos una carrera con acceso exclusivo.");

    const data = {
      name: name.trim(),
      description: description.trim(),
      department,
      type,
      exclusive,
      exclusive_degrees: exclusive ? degrees : [],
      num_days_limit: days,
    };

    try {
      setSaving(true);
      if (itemId) {
        await updateItem(itemId, data);
      } else {
        await createItem(data, adminData.id);
      }
      navigation.goBack();
    } catch (e) {
      console.warn("Error guardando artículo:", e);
      Alert.alert("Error", "No se ha podido guardar el artículo. Revisa tu conexión y tus permisos.");
    } finally {
      setSaving(false);
    }
  };

  if (loadingItem) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: Colors.backgroundLight }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Nombre</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Ej: Portátil Dell 01"
          placeholderTextColor={Colors.textSecondary}
        />

        <Text style={styles.label}>Descripción</Text>
        <TextInput
          style={[styles.input, { minHeight: 80 }]}
          value={description}
          onChangeText={setDescription}
          multiline
          textAlignVertical="top"
          placeholder="Características, accesorios incluidos…"
          placeholderTextColor={Colors.textSecondary}
        />

        <Text style={styles.label}>Departamento</Text>
        <View style={styles.pickerBox}>
          <Picker
            selectedValue={department}
            onValueChange={(v) => setDepartment(v)}
            style={{ color: Colors.text }}
          >
            {departments.map((d) => (
              <Picker.Item key={d} label={DEPARTMENT_LABELS[d]} value={d} />
            ))}
          </Picker>
        </View>

        <Text style={styles.label}>Tipo</Text>
        <View style={styles.pickerBox}>
          <Picker
            selectedValue={type}
            onValueChange={(v) => setType(v)}
            style={{ color: Colors.text }}
          >
            {ALL_TYPES.map((t) => (
              <Picker.Item key={t} label={TYPE_LABELS[t]} value={t} />
            ))}
          </Picker>
        </View>

        <Text style={styles.label}>Plazo máximo de préstamo (días)</Text>
        <TextInput
          style={styles.input}
          value={daysLimit}
          onChangeText={setDaysLimit}
          keyboardType="number-pad"
        />

        <View style={styles.switchRow}>
          <Text style={[styles.label, { marginBottom: 0 }]}>Acceso exclusivo por carrera</Text>
          <Switch
            value={exclusive}
            onValueChange={setExclusive}
            trackColor={{ true: Colors.primaryLight, false: Colors.border }}
            thumbColor={exclusive ? Colors.primary : Colors.surface}
          />
        </View>

        {exclusive && (
          <View style={styles.chips}>
            {ALL_DEGREES.map((d) => (
              <TouchableOpacity
                key={d}
                onPress={() => toggleDegree(d)}
                style={[styles.chip, degrees.includes(d) && styles.chipActive]}
              >
                <Text style={[styles.chipText, degrees.includes(d) && styles.chipTextActive]}>
                  {DEGREE_LABELS[d]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <TouchableOpacity
          style={[styles.button, saving && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color={Colors.textLight} />
          ) : (
            <Text style={styles.buttonText}>{itemId ? "Guardar cambios" : "Crear artículo"}</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.backgroundLight },
  label: { ...Typography.subheading, fontSize: 14, color: Colors.primaryDark, marginBottom: Spacing.sm },
  input: {
    backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium, padding: Spacing.md,
    marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.border,
    fontFamily: Typography.body.fontFamily, fontSize: Typography.body.fontSize, color: Colors.text,
  },
  pickerBox: {
    backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium,
    borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.md,
  },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: Spacing.md },
  chips: { flexDirection: "row", flexWrap: "wrap", marginBottom: Spacing.md },
  chip: {
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Spacing.radiusRound,
    borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface,
    marginRight: Spacing.sm, marginBottom: Spacing.sm,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { ...Typography.small, color: Colors.primaryDark },
  chipTextActive: { color: Colors.textLight },
  button: { backgroundColor: Colors.primary, padding: Spacing.md, borderRadius: Spacing.radiusMedium, alignItems: "center", marginTop: Spacing.sm },
  buttonText: { ...Typography.button, color: Colors.textLight },
});