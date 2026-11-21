import React, { useEffect, useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, Switch, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { useAuth } from "../../context/AuthContext";
import { createItem, getItemById, updateItem } from "../../services/itemsService";
import { pickItemPhoto } from "../../services/photoService";
import type { PhotoSource } from "../../services/photoService";
import ItemImage from "../../components/ItemImage";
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
  const [photo, setPhoto] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [exclusive, setExclusive] = useState(false);
  const [degrees, setDegrees] = useState<Degree[]>([]);
  const [loadingItem, setLoadingItem] = useState(!!itemId);
  const [saving, setSaving] = useState(false);

  const photoIsDataUri = photo.startsWith("data:");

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
          setPhoto(item.photo ?? "");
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

  const handlePickPhoto = async (source: PhotoSource) => {
    try {
      setProcessingPhoto(true);
      const result = await pickItemPhoto(source);
      if (result) {
        setPhoto(result);
        setShowUrlInput(false);
      }
    } catch (e: any) {
      if (e?.message === "CAMERA_PERMISSION_DENIED") {
        Alert.alert(
          "Permiso de cámara",
          "Necesitas conceder acceso a la cámara en los ajustes del móvil para hacer la foto."
        );
      } else {
        console.warn("Error obteniendo la foto:", e);
        Alert.alert("Error", "No se ha podido procesar la foto. Inténtalo de nuevo.");
      }
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleSave = async () => {
    if (saving || processingPhoto || !adminData) return;

    const days = Number(daysLimit);
    if (!name.trim()) return Alert.alert("Falta el nombre", "Escribe el nombre del artículo.");
    if (!department) return Alert.alert("Falta el departamento", "Selecciona un departamento.");
    if (!Number.isInteger(days) || days < 1 || days > 365)
      return Alert.alert("Plazo no válido", "Introduce un número de días entre 1 y 365.");
    if (!photo.trim())
      return Alert.alert("Falta la foto", "Haz una foto, elige una de la galería o indica una URL.");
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
      photo: photo.trim(),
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
        {/* FOTO */}
        <Text style={styles.label}>Foto *</Text>

        {photo.trim().length > 0 ? (
          <ItemImage uri={photo.trim()} type={type} style={styles.preview} iconSize={48} />
        ) : (
          <View style={styles.previewEmpty}>
            <Ionicons name="image-outline" size={40} color={Colors.textSecondary} />
            <Text style={styles.previewEmptyText}>Todavía no has añadido ninguna foto</Text>
          </View>
        )}

        <View style={styles.photoButtons}>
          <TouchableOpacity
            style={[styles.photoButton, processingPhoto && { opacity: 0.6 }]}
            onPress={() => handlePickPhoto("camera")}
            disabled={processingPhoto}
          >
            <Ionicons name="camera-outline" size={20} color={Colors.primary} />
            <Text style={styles.photoButtonText}>Hacer foto</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.photoButton, processingPhoto && { opacity: 0.6 }]}
            onPress={() => handlePickPhoto("library")}
            disabled={processingPhoto}
          >
            <Ionicons name="images-outline" size={20} color={Colors.primary} />
            <Text style={styles.photoButtonText}>Galería</Text>
          </TouchableOpacity>
        </View>

        {processingPhoto && (
          <View style={styles.processingRow}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.processingText}>Procesando foto…</Text>
          </View>
        )}

        <View style={styles.photoLinks}>
          <TouchableOpacity onPress={() => setShowUrlInput((v) => !v)}>
            <Text style={styles.linkText}>
              {showUrlInput ? "Ocultar enlace" : "Usar un enlace (URL)"}
            </Text>
          </TouchableOpacity>

          {photo.length > 0 && (
            <TouchableOpacity onPress={() => setPhoto("")}>
              <Text style={styles.linkDanger}>Quitar foto</Text>
            </TouchableOpacity>
          )}
        </View>

        {showUrlInput && (
          <TextInput
            style={styles.input}
            value={photoIsDataUri ? "" : photo}
            onChangeText={setPhoto}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://..."
            placeholderTextColor={Colors.textSecondary}
          />
        )}

        {/* DATOS */}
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
          style={[styles.button, (saving || processingPhoto) && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={saving || processingPhoto}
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
  preview: { width: "100%", height: 200, borderRadius: Spacing.radiusMedium, marginBottom: Spacing.sm },
  previewEmpty: {
    width: "100%", height: 200, borderRadius: Spacing.radiusMedium, marginBottom: Spacing.sm,
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderStyle: "dashed",
    justifyContent: "center", alignItems: "center",
  },
  previewEmptyText: { ...Typography.small, color: Colors.textSecondary, marginTop: Spacing.sm },
  photoButtons: { flexDirection: "row", marginBottom: Spacing.sm },
  photoButton: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    padding: Spacing.md, borderRadius: Spacing.radiusMedium, borderWidth: 1,
    borderColor: Colors.primary, backgroundColor: Colors.surface, marginRight: Spacing.sm,
  },
  photoButtonText: { ...Typography.button, color: Colors.primary, marginLeft: Spacing.sm },
  processingRow: { flexDirection: "row", alignItems: "center", marginBottom: Spacing.sm },
  processingText: { ...Typography.small, color: Colors.textSecondary, marginLeft: Spacing.sm },
  photoLinks: { flexDirection: "row", justifyContent: "space-between", marginBottom: Spacing.md },
  linkText: { ...Typography.small, color: Colors.primary },
  linkDanger: { ...Typography.small, color: Colors.error },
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