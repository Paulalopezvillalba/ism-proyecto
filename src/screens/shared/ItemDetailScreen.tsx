import React, { useCallback, useState } from "react";
import {
  ActivityIndicator, Alert, ScrollView, StyleSheet,
  Text, TouchableOpacity, View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { useAuth } from "../../context/AuthContext";
import { deleteItem, getItemById } from "../../services/itemsService";
import type { Item } from "../../types/item";
import {
  DEGREE_LABELS, DEPARTMENT_LABELS, STATE_LABELS, TYPE_LABELS,
} from "../../utils/labels";
import { Colors, Typography, Spacing } from "../../theme";

type Props = NativeStackScreenProps<MainStackParamList, "ItemDetail">;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

export default function ItemDetailScreen({ navigation, route }: Props) {
  const { itemId } = route.params;
  const { role } = useAuth();
  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const data = await getItemById(itemId);
          if (active) setItem(data);
        } catch (e) {
          console.warn("Error cargando artículo:", e);
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }, [itemId])
  );

  const handleDelete = () => {
    if (!item) return;
    if (item.state === "LOANED") {
      Alert.alert("No se puede eliminar", "El artículo está prestado actualmente.");
      return;
    }
    Alert.alert("Eliminar artículo", `¿Eliminar "${item.name}" del inventario?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteItem(item.id);
            navigation.goBack();
          } catch (e) {
            console.warn("Error eliminando:", e);
            Alert.alert("Error", "No se ha podido eliminar el artículo.");
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={styles.center}>
        <Text style={styles.value}>El artículo no existe o no tienes acceso.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{item.name}</Text>
      <Text style={styles.description}>{item.description || "Sin descripción."}</Text>

      <Row label="Estado" value={STATE_LABELS[item.state]} />
      <Row label="Tipo" value={TYPE_LABELS[item.type]} />
      <Row label="Departamento" value={DEPARTMENT_LABELS[item.department]} />
      <Row label="Plazo máximo de préstamo" value={`${item.num_days_limit} días`} />
      <Row
        label="Acceso"
        value={
          item.exclusive
            ? `Exclusivo: ${item.exclusive_degrees.map((d) => DEGREE_LABELS[d]).join(", ")}`
            : "Todas las carreras"
        }
      />

      {role === "admin" && (
        <>
          <Row label="Código de etiqueta (QR)" value={item.tag} />

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => navigation.navigate("ItemForm", { itemId: item.id })}
            >
              <Text style={styles.primaryText}>Editar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.dangerButton} onPress={handleDelete}>
              <Text style={styles.dangerText}>Eliminar</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: Spacing.lg, backgroundColor: Colors.backgroundLight, flexGrow: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.backgroundLight, padding: Spacing.lg },
  title: { ...Typography.heading, color: Colors.primaryDark },
  description: { ...Typography.body, color: Colors.textSecondary, marginVertical: Spacing.md },
  row: { paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border },
  label: { ...Typography.small, color: Colors.textSecondary },
  value: { ...Typography.body, color: Colors.text },
  actions: { marginTop: Spacing.xl },
  primaryButton: { backgroundColor: Colors.primary, padding: Spacing.md, borderRadius: Spacing.radiusMedium, alignItems: "center" },
  primaryText: { ...Typography.button, color: Colors.textLight },
  dangerButton: { padding: Spacing.md, borderRadius: Spacing.radiusMedium, alignItems: "center", marginTop: Spacing.sm, borderWidth: 1, borderColor: Colors.error },
  dangerText: { ...Typography.button, color: Colors.error },
});