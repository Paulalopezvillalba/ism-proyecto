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
import type { Item, ItemDepartment } from "../../types/item";
import { DEPARTMENT_LABELS } from "../../utils/labels";
import { Colors, Typography, Spacing } from "../../theme";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "Catalog">,
  NativeStackScreenProps<MainStackParamList>
>;

export default function CatalogScreen({ navigation }: Props) {
  const { role, userData, adminData } = useAuth();
  const isAdmin = role === "admin";

  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState<ItemDepartment | "ALL">("ALL");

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

  // Recarga cada vez que la pestaña vuelve a estar en primer plano
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const filtered = useMemo(() => {
    const text = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        (dept === "ALL" || i.department === dept) &&
        (!text || i.name.toLowerCase().includes(text))
    );
  }, [items, search, dept]);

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
          {(["ALL", ...departments] as (ItemDepartment | "ALL")[]).map((d) => (
            <TouchableOpacity
              key={d}
              onPress={() => setDept(d)}
              style={[styles.chip, dept === d && styles.chipActive]}
            >
              <Text style={[styles.chipText, dept === d && styles.chipTextActive]}>
                {d === "ALL" ? "Todos" : DEPARTMENT_LABELS[d]}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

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
            {isAdmin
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
  error: { ...Typography.small, color: Colors.error, marginBottom: Spacing.sm },
  empty: { ...Typography.body, color: Colors.textSecondary, textAlign: "center", marginTop: Spacing.xl },
  addButton: {
    backgroundColor: Colors.primary, padding: Spacing.md,
    borderRadius: Spacing.radiusMedium, alignItems: "center", marginTop: Spacing.sm,
  },
  addButtonText: { ...Typography.button, color: Colors.textLight },
});