import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator, FlatList, RefreshControl,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import { useAuth } from "../../context/AuthContext";
import { getCatalogForUser, getItemsForAdmin } from "../../services/itemsService";
import ItemCard from "../../components/ItemCard";
import SelectSheet from "../../components/SelectSheet";
import type { SelectOption } from "../../components/SelectSheet";
import type { Item, ItemDepartment, ItemType } from "../../types/item";
import { DEGREE_LABELS, DEPARTMENT_LABELS, TYPE_LABELS } from "../../utils/labels";
import { Colors, Typography, Spacing } from "../../theme";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "Catalog">,
  NativeStackScreenProps<MainStackParamList>
>;

type StatusFilter = "ALL" | "AVAILABLE" | "LOANED";
type ScopeFilter = "GENERAL" | "CAREER";

// ---------- Utilidades ----------

const stateRank = (i: Item) => (i.state === "AVAILABLE" ? 0 : 1);

function matchesText(i: Item, text: string, isAdmin: boolean) {
  if (!text) return true;
  return (
    i.name.toLowerCase().includes(text) ||
    (isAdmin && (i.tag ?? "").toLowerCase().includes(text))
  );
}

function matchesStatus(i: Item, status: StatusFilter) {
  return status === "ALL" || i.state === status;
}

// "Todos", "Informática" o "Informática +1"
function summarize<T extends string>(values: T[], labels: Record<T, string>): string {
  if (values.length === 0) return "Todos";
  if (values.length === 1) return labels[values[0]];
  return `${labels[values[0]]} +${values.length - 1}`;
}

// ---------- Componentes pequeños ----------

function StatusTile({
  label, count, active, dotColor, onPress,
}: {
  label: string;
  count: number;
  active: boolean;
  dotColor?: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[styles.tile, active && styles.tileActive]}
    >
      <Text style={[styles.tileCount, active && styles.tileTextActive]}>{count}</Text>
      <View style={styles.tileLabelRow}>
        {dotColor && <View style={[styles.dot, { backgroundColor: dotColor }]} />}
        <Text style={[styles.tileLabel, active && styles.tileTextActive]}>{label}</Text>
      </View>
    </TouchableOpacity>
  );
}

function FilterButton({
  label, valueLabel, active, onPress,
}: {
  label: string;
  valueLabel: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[styles.filterButton, active && styles.filterButtonActive]}
    >
      <View style={styles.filterButtonTexts}>
        <Text style={styles.filterButtonLabel}>{label}</Text>
        <Text
          style={[styles.filterButtonValue, active && styles.filterButtonValueActive]}
          numberOfLines={1}
        >
          {valueLabel}
        </Text>
      </View>
      <Ionicons
        name="chevron-down"
        size={18}
        color={active ? Colors.primary : Colors.textSecondary}
      />
    </TouchableOpacity>
  );
}

// ---------- Pantalla ----------

export default function CatalogScreen({ navigation }: Props) {
  const { role, userData, adminData } = useAuth();
  const isAdmin = role === "admin";

  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [dept, setDept] = useState<ItemDepartment[]>([]); // vacío = todos
  const [type, setType] = useState<ItemType[]>([]);       // vacío = todos
  const [status, setStatus] = useState<StatusFilter>("ALL");
  
  // NUEVO ESTADO: Filtro de ámbito (General / Mi carrera)
  // Vacío significa que se muestran ambos (todos)
  const [scope, setScope] = useState<ScopeFilter[]>([]);
  
  const [openSheet, setOpenSheet] = useState<"dept" | "type" | null>(null);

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

  const departments = isAdmin ? adminData?.departments ?? [] : [];

  const typesPresent = useMemo(
    () => Array.from(new Set(items.map((i) => i.type))),
    [items]
  );

  useEffect(() => {
    setType((prev) => {
      const next = prev.filter((t) => typesPresent.includes(t));
      return next.length === prev.length ? prev : next;
    });
  }, [typesPresent]);

  const text = search.trim().toLowerCase();

  // 1) Búsqueda + departamentos + tipos + ámbito (sin estado de disponibilidad)
  const baseList = useMemo(
    () =>
      items.filter((i) => {
        // Lógica del nuevo filtro de ámbito
        const matchesScope =
          scope.length === 0 ||
          (scope.includes("GENERAL") && !i.exclusive) ||
          (scope.includes("CAREER") && i.exclusive);

        return (
          matchesText(i, text, isAdmin) &&
          matchesScope &&
          (dept.length === 0 || dept.includes(i.department)) &&
          (type.length === 0 || type.includes(i.type))
        );
      }),
    [items, text, isAdmin, dept, type, scope]
  );

  // 2) Contadores de los botones de estado
  const counts = useMemo(() => {
    const available = baseList.filter((i) => i.state === "AVAILABLE").length;
    return {
      total: baseList.length,
      available,
      loaned: baseList.length - available,
    };
  }, [baseList]);

  // 3) Estado + orden
  const visible = useMemo(() => {
    const list = baseList.filter((i) => matchesStatus(i, status));
    return [...list].sort(
      (a, b) => stateRank(a) - stateRank(b) || a.name.localeCompare(b.name)
    );
  }, [baseList, status]);

  // Opciones de los selectores
  const deptPool = useMemo(
    () =>
      items.filter(
        (i) =>
          matchesText(i, text, isAdmin) &&
          (type.length === 0 || type.includes(i.type)) &&
          matchesStatus(i, status)
      ),
    [items, text, isAdmin, type, status]
  );

  const deptOptions = useMemo<SelectOption<ItemDepartment>[]>(
    () =>
      departments.map((d) => ({
        value: d,
        label: DEPARTMENT_LABELS[d],
        count: deptPool.filter((i) => i.department === d).length,
      })),
    [departments, deptPool]
  );

  const typePool = useMemo(
    () =>
      items.filter(
        (i) =>
          matchesText(i, text, isAdmin) &&
          (dept.length === 0 || dept.includes(i.department)) &&
          matchesStatus(i, status)
      ),
    [items, text, isAdmin, dept, status]
  );

  const typeOptions = useMemo<SelectOption<ItemType>[]>(
    () =>
      typesPresent.map((t) => ({
        value: t,
        label: TYPE_LABELS[t],
        count: typePool.filter((i) => i.type === t).length,
      })),
    [typesPresent, typePool]
  );

  const hasFilters =
    text !== "" || dept.length > 0 || type.length > 0 || status !== "ALL" || scope.length > 0;

  const clearFilters = () => {
    setSearch("");
    setDept([]);
    setType([]);
    setStatus("ALL");
    setScope([]);
  };

  // Alternar selección del ámbito
  const toggleScope = (val: ScopeFilter) => {
    setScope((prev) =>
      prev.includes(val) ? prev.filter((s) => s !== val) : [...prev, val]
    );
  };

  const total = items.length;
  const noun = total === 1 ? "artículo" : "artículos";
  const counterText = hasFilters
    ? `Mostrando ${visible.length} de ${total} ${noun}`
    : `${total} ${noun}`;

  const showDeptFilter = isAdmin && departments.length > 1;
  const showTypeFilter = typesPresent.length > 1;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const header = (
    <View>
      <TextInput
        style={styles.search}
        placeholder={isAdmin ? "Buscar por nombre o código" : "Buscar por nombre"}
        placeholderTextColor={Colors.textSecondary}
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
        returnKeyType="search"
      />

      {/* NUEVO: Filtros de ámbito para el usuario (General / Mi Carrera) */}
      {!isAdmin && userData && (
        <View style={styles.scopeRow}>
          <TouchableOpacity
            style={[styles.chip, scope.includes("GENERAL") && styles.chipActive]}
            onPress={() => toggleScope("GENERAL")}
            activeOpacity={0.8}
          >
            <Ionicons 
              name="globe-outline" 
              size={16} 
              color={scope.includes("GENERAL") ? Colors.textLight : Colors.primary} 
            />
            <Text style={[styles.chipText, scope.includes("GENERAL") && styles.chipTextActive]}>
              General
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.chip, scope.includes("CAREER") && styles.chipActive]}
            onPress={() => toggleScope("CAREER")}
            activeOpacity={0.8}
          >
            <Ionicons 
              name="school-outline" 
              size={16} 
              color={scope.includes("CAREER") ? Colors.textLight : Colors.primary} 
            />
            <Text style={[styles.chipText, scope.includes("CAREER") && styles.chipTextActive]}>
              {DEGREE_LABELS[userData.degree] ?? userData.degree}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {items.length > 0 && (
        <>
          {/* Estado: resumen (admin) y selector (ambos) */}
          <View style={styles.statusRow}>
            <StatusTile
              label="Todos"
              count={counts.total}
              active={status === "ALL"}
              onPress={() => setStatus("ALL")}
            />
            <StatusTile
              label="Disponibles"
              count={counts.available}
              dotColor={Colors.success}
              active={status === "AVAILABLE"}
              onPress={() => setStatus("AVAILABLE")}
            />
            <StatusTile
              label="Prestados"
              count={counts.loaned}
              dotColor={Colors.warning}
              active={status === "LOANED"}
              onPress={() => setStatus("LOANED")}
            />
          </View>

          {/* Departamento y tipo: desplegables */}
          {(showDeptFilter || showTypeFilter) && (
            <View style={styles.filtersRow}>
              {showDeptFilter && (
                <FilterButton
                  label="Departamento"
                  valueLabel={summarize(dept, DEPARTMENT_LABELS)}
                  active={dept.length > 0}
                  onPress={() => setOpenSheet("dept")}
                />
              )}
              {showTypeFilter && (
                <FilterButton
                  label="Tipo"
                  valueLabel={summarize(type, TYPE_LABELS)}
                  active={type.length > 0}
                  onPress={() => setOpenSheet("type")}
                />
              )}
            </View>
          )}

          <View style={styles.counterRow}>
            <Text style={styles.count}>{counterText}</Text>
            {hasFilters && (
              <TouchableOpacity onPress={clearFilters}>
                <Text style={styles.clearText}>Limpiar filtros</Text>
              </TouchableOpacity>
            )}
          </View>
        </>
      )}

      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={visible}
        keyExtractor={(i) => i.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <ItemCard
            item={item}
            isAdmin={isAdmin}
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
          <View style={styles.emptyBox}>
            <Ionicons
              name={items.length > 0 ? "search-outline" : "cube-outline"}
              size={40}
              color={Colors.textSecondary}
            />
            <Text style={styles.empty}>
              {items.length > 0
                ? "Ningún artículo coincide con los filtros."
                : isAdmin
                ? "Todavía no hay artículos en tus departamentos. Pulsa + para añadir el primero."
                : "No hay artículos disponibles para tu carrera."}
            </Text>
            {items.length > 0 && hasFilters && (
              <TouchableOpacity style={styles.clearButton} onPress={clearFilters}>
                <Text style={styles.clearButtonText}>Limpiar filtros</Text>
              </TouchableOpacity>
            )}
          </View>
        }
        contentContainerStyle={{ paddingBottom: isAdmin ? 96 : Spacing.lg }}
      />

      {isAdmin && (
        <TouchableOpacity
          style={styles.fab}
          onPress={() => navigation.navigate("ItemForm")}
          activeOpacity={0.85}
          accessibilityLabel="Añadir artículo"
        >
          <Ionicons name="add" size={30} color={Colors.textLight} />
        </TouchableOpacity>
      )}

      <SelectSheet<ItemDepartment>
        visible={openSheet === "dept"}
        title="Departamento"
        allLabel="Todos los departamentos"
        allCount={deptPool.length}
        options={deptOptions}
        selected={dept}
        onChange={setDept}
        onClose={() => setOpenSheet(null)}
      />
      <SelectSheet<ItemType>
        visible={openSheet === "type"}
        title="Tipo de material"
        allLabel="Todos los tipos"
        allCount={typePool.length}
        options={typeOptions}
        selected={type}
        onChange={setType}
        onClose={() => setOpenSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.backgroundLight,
  },

  search: {
    backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium,
    borderWidth: 1, borderColor: Colors.border, padding: Spacing.md,
    marginBottom: Spacing.md, fontFamily: Typography.body.fontFamily,
    fontSize: Typography.body.fontSize, color: Colors.text,
  },

  // ESTILOS NUEVOS PARA LOS CHIPS DE GENERAL / CARRERA
  scopeRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Spacing.radiusRound,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    ...Typography.small,
    color: Colors.primary,
    fontFamily: Typography.button.fontFamily,
    marginLeft: 6,
  },
  chipTextActive: {
    color: Colors.textLight,
  },

  statusRow: { flexDirection: "row", gap: Spacing.sm, marginBottom: 12 },
  tile: {
    flex: 1, alignItems: "center", paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium,
    borderWidth: 1, borderColor: Colors.border,
  },
  tileActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  tileCount: { ...Typography.heading, fontSize: 20, color: Colors.primaryDark },
  tileLabelRow: { flexDirection: "row", alignItems: "center", marginTop: 2 },
  tileLabel: { ...Typography.small, color: Colors.textSecondary },
  tileTextActive: { color: Colors.textLight },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 5 },

  filtersRow: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  filterButton: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium,
    borderWidth: 1, borderColor: Colors.border,
    paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md,
  },
  filterButtonActive: { borderColor: Colors.primary, borderWidth: 1.5 },
  filterButtonTexts: { flex: 1, marginRight: Spacing.sm },
  filterButtonLabel: { ...Typography.small, fontSize: 11, color: Colors.textSecondary },
  filterButtonValue: { ...Typography.body, fontSize: 14, color: Colors.text },
  filterButtonValueActive: { color: Colors.primary, fontFamily: Typography.button.fontFamily },

  counterRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginTop: Spacing.xs, marginBottom: Spacing.md,
  },
  count: { ...Typography.small, color: Colors.textSecondary },
  clearText: { ...Typography.small, color: Colors.primary, fontFamily: Typography.button.fontFamily },
  error: { ...Typography.small, color: Colors.error, marginBottom: Spacing.sm },

  emptyBox: { alignItems: "center", marginTop: Spacing.xl, paddingHorizontal: Spacing.lg },
  empty: { ...Typography.body, color: Colors.textSecondary, textAlign: "center", marginTop: Spacing.sm },
  clearButton: {
    marginTop: Spacing.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg,
    borderRadius: Spacing.radiusMedium, borderWidth: 1, borderColor: Colors.primary,
    backgroundColor: Colors.surface,
  },
  clearButtonText: { ...Typography.button, color: Colors.primary },

  fab: {
    position: "absolute", right: Spacing.lg, bottom: Spacing.lg,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: Colors.primary, justifyContent: "center", alignItems: "center",
    elevation: 5,
    shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 },
  },
});