import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator, FlatList, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { CompositeScreenProps, useFocusEffect } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import { useAuth } from "../../context/AuthContext";
import { getCatalogForUser, getItemsForAdmin } from "../../services/itemsService";
import ItemCard from "../../components/ItemCard";
import type { Item, ItemDepartment, ItemType } from "../../types/item";
import { DEPARTMENT_LABELS, TYPE_LABELS } from "../../utils/labels";
import { Colors, Typography, Spacing } from "../../theme";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "Catalog">,
  NativeStackScreenProps<MainStackParamList>
>;

function Chip({
  label, active, onPress,
}: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function CatalogScreen({ navigation }: Props) {
  const { role, userData, adminData } = useAuth();
  const isAdmin = role === "admin";

  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [dept, setDept] = useState<ItemDepartment | "ALL">("ALL");
  const [type, setType] = useState<ItemType | "ALL">("ALL");
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const load = useCallback(async () => {
    try {
      let data: Item[] = [];
      if (isAdmin && adminData) {
        data = await getItemsForAdmin(adminData.departments);
      } else if (userData) {
        data = await getCatalogForUser(userData.degree);
      }
      setItems(data);
      setError(null);
    } catch (e) {
      console.warn("Error cargando artículos:", e);
      setError("No se han podido cargar los artículos. Comprueba tu conexión.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAdmin, adminData, userData]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const typesPresent = useMemo(
    () => Array.from(new Set(items.map((i) => i.type))),
    [items]
  );

  const filtered = useMemo(() => {
    const text = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        (dept === "ALL" || i.department === dept) &&
        (type === "ALL" || i.type === type) &&
        (!onlyAvailable || i.state === "AVAILABLE") &&
        (!text || i.name.toLowerCase().includes(text))
    );
  }, [items, search, dept, type, onlyAvailable]);

  const departments = isAdmin ? adminData?.departments ?? [] : [];

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.search}
        placeholder="Buscar por nombre"
        placeholderTextColor={Colors.textSecondary}
        value={search}
        onChangeText={setSearch}
      />

      {departments.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
          <Chip label="Todos los departamentos" active={dept === "ALL"} onPress={() => setDept("ALL")} />
          {departments.map((d) => (
            <Chip key={d} label={DEPARTMENT_LABELS[d]} active={dept === d} onPress={() => setDept(d)} />
          ))}
        </ScrollView>
      )}

      {items.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
          <Chip
            label="Solo disponibles"
            active={onlyAvailable}
            onPress={() => setOnlyAvailable((v) => !v)}
          />
          <Chip label="Todos los tipos" active={type === "ALL"} onPress={() => setType("ALL")} />
          {typesPresent.map((t) => (
            <Chip key={t} label={TYPE_LABELS[t]} active={type === t} onPress={() => setType(t)} />
          ))}
        </ScrollView>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      {items.length > 0 && (
        <Text style={styles.count}>
          {filtered.length} {filtered.length === 1 ? "artículo" : "artículos"}
        </Text>
      )}

      <FlatList
        data={filtered}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => (
          <ItemCard
            item={item}
            onPress={() => navigation.navigate("ItemDetail", { itemId: item.id })}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            tintColor={Colors.primary}
          />
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {items.length > 0
              ? "Ningún artículo coincide con los filtros."
              : isAdmin
              ? "Todavía no hay artículos en tus departamentos."
              : "No hay artículos disponibles para tu carrera."}
          </Text>
        }
        contentContainerStyle={{ paddingBottom: Spacing.lg }}
      />

      {isAdmin && (
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => navigation.navigate("ItemForm")}
        >
          <Text style={styles.addButtonText}>+ Añadir artículo</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.backgroundLight, padding: Spacing.md },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.backgroundLight },
  search: {
    backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium,
    borderWidth: 1, borderColor: Colors.border, padding: Spacing.md,
    marginBottom: Spacing.sm, fontFamily: Typography.body.fontFamily,
    fontSize: Typography.body.fontSize, color: Colors.text,
  },
  chips: { flexGrow: 0, marginBottom: Spacing.sm },
  chip: {
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
    borderRadius: Spacing.radiusRound, borderWidth: 1,
    borderColor: Colors.border, backgroundColor: Colors.surface, marginRight: Spacing.sm,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { ...Typography.small, color: Colors.primaryDark },
  chipTextActive: { color: Colors.textLight },
  count: { ...Typography.small, color: Colors.textSecondary, marginBottom: Spacing.sm },
  error: { ...Typography.small, color: Colors.error, marginBottom: Spacing.sm },
  empty: { ...Typography.body, color: Colors.textSecondary, textAlign: "center", marginTop: Spacing.xl },
  addButton: {
    backgroundColor: Colors.primary, padding: Spacing.md,
    borderRadius: Spacing.radiusMedium, alignItems: "center", marginTop: Spacing.sm,
  },
  addButtonText: { ...Typography.button, color: Colors.textLight },
});