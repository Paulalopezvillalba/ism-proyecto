
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { useAuth } from "../../context/AuthContext";
import {
  confirmReturn,
  createReturn,
  getReturnsOverview,
  type LoanReturnDetails,
  type PendingReturnDetails,
  type ReturnsOverview,
} from "../../services/returnsService";
import { DEPARTMENT_LABELS } from "../../utils/labels";
import { Colors, Spacing, Typography } from "../../theme";

type Filter = "create" | "confirm";
type ListEntry = LoanReturnDetails | PendingReturnDetails;
type Nav = NativeStackNavigationProp<MainStackParamList>;

function formatDate(value: unknown): string {
  let date: Date | null = null;

  if (value instanceof Date) date = value;
  else if (typeof value === "string" || typeof value === "number")
    date = new Date(value);
  else if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof (value as any).toDate === "function"
  ) {
    date = (value as any).toDate();
  }

  if (!date || Number.isNaN(date.getTime())) return "Sin fecha";

  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default function ReturnsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { firebaseUser } = useAuth();

  const [overview, setOverview] = useState<ReturnsOverview>({
    loansToReturn: [],
    returnsToConfirm: [],
  });

  const [filter, setFilter] = useState<Filter>("create");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    async (refresh = false) => {
      const adminId = firebaseUser?.uid;
      if (!adminId) return;

      if (refresh) setRefreshing(true);

      try {
        setOverview(await getReturnsOverview(adminId));
      } catch (error) {
        Alert.alert(
          "No se pudieron cargar",
          error instanceof Error ? error.message : "Inténtalo de nuevo."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [firebaseUser?.uid]
  );

  useEffect(() => {
    const initialLoad = async () => {
      await load();
    };

    void initialLoad();
  }, [load]);

  const performCreate = async (entry: LoanReturnDetails) => {
    const adminId = firebaseUser?.uid;
    if (!adminId) return;

    setBusyId(entry.loan.id);

    try {
      await createReturn(entry.loan.id, adminId);
      await load(true);

      Alert.alert(
        "Devolución creada",
        "Ahora queda pendiente de confirmación."
      );
    } catch (error) {
      Alert.alert(
        "No se pudo crear",
        error instanceof Error ? error.message : "Inténtalo de nuevo."
      );
      await load(true);
    } finally {
      setBusyId(null);
    }
  };

  const performConfirm = async (entry: PendingReturnDetails) => {
    const adminId = firebaseUser?.uid;
    if (!adminId) return;

    setBusyId(entry.returnRecord.id);

    try {
      await confirmReturn(entry.returnRecord, adminId);
      await load(true);

      Alert.alert(
        "Devolución confirmada",
        "El artículo ya está disponible en el inventario."
      );
    } catch (error) {
      Alert.alert(
        "No se pudo confirmar",
        error instanceof Error ? error.message : "Inténtalo de nuevo."
      );
      await load(true);
    } finally {
      setBusyId(null);
    }
  };

  const askCreate = (entry: LoanReturnDetails) =>
    Alert.alert(
      "Crear devolución",
      `¿Registrar la devolución de «${entry.item.name}»?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Crear",
          onPress: () => {
            void performCreate(entry);
          },
        },
      ]
    );

  const askConfirm = (entry: PendingReturnDetails) =>
    Alert.alert(
      "Confirmar devolución",
      `¿Confirmas que has recibido «${entry.item.name}»? El artículo volverá a estar disponible.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Confirmar",
          onPress: () => {
            void performConfirm(entry);
          },
        },
      ]
    );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const activeList: ListEntry[] =
    filter === "create"
      ? overview.loansToReturn
      : overview.returnsToConfirm;

  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top + Spacing.md },
      ]}
    >
      <Text style={styles.title}>Devoluciones</Text>

      <View style={styles.filters}>
        <TouchableOpacity
          style={[styles.filter, filter === "create" && styles.filterActive]}
          onPress={() => setFilter("create")}
          accessibilityRole="button"
        >
          <Text
            style={[
              styles.filterText,
              filter === "create" && styles.filterTextActive,
            ]}
          >
            Por crear
          </Text>

          <Text
            style={[styles.count, filter === "create" && styles.countActive]}
          >
            {overview.loansToReturn.length}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filter, filter === "confirm" && styles.filterActive]}
          onPress={() => setFilter("confirm")}
          accessibilityRole="button"
        >
          <Text
            style={[
              styles.filterText,
              filter === "confirm" && styles.filterTextActive,
            ]}
          >
            Por confirmar
          </Text>

          <Text
            style={[styles.count, filter === "confirm" && styles.countActive]}
          >
            {overview.returnsToConfirm.length}
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList<ListEntry>
        data={activeList}
        keyExtractor={(entry) =>
          "returnRecord" in entry
            ? entry.returnRecord.id
            : entry.loan.id
        }
        contentContainerStyle={
          activeList.length ? styles.list : styles.emptyList
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={Colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons
              name={
                filter === "create"
                  ? "file-tray-outline"
                  : "checkmark-done-outline"
              }
              size={46}
              color={Colors.primaryLight}
            />

            <Text style={styles.emptyTitle}>
              {filter === "create"
                ? "No hay préstamos pendientes"
                : "No hay devoluciones por confirmar"}
            </Text>

            <Text style={styles.emptyText}>
              {filter === "create"
                ? "Los préstamos de tus departamentos aparecerán aquí."
                : "Las devoluciones que registres aparecerán aquí."}
            </Text>
          </View>
        }
        renderItem={({ item: entry }) => {
          const isPendingReturn = "returnRecord" in entry;

          const actionId = isPendingReturn
            ? entry.returnRecord.id
            : entry.loan.id;

          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.icon}>
                  <Ionicons
                    name="cube-outline"
                    size={23}
                    color={Colors.primary}
                  />
                </View>

                <View style={styles.details}>
                  <Text style={styles.itemName}>{entry.item.name}</Text>

                  <Text style={styles.department}>
                    {DEPARTMENT_LABELS[entry.item.department]}
                  </Text>
                </View>
              </View>

              <View style={styles.infoRow}>
                <Ionicons
                  name="person-outline"
                  size={17}
                  color={Colors.textSecondary}
                />
                <Text style={styles.infoText} numberOfLines={1}>
                  {entry.userEmail}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Ionicons
                  name="calendar-outline"
                  size={17}
                  color={Colors.textSecondary}
                />
                <Text style={styles.infoText}>
                  Préstamo: {formatDate(entry.loan.start_date)}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Ionicons
                  name="time-outline"
                  size={17}
                  color={Colors.textSecondary}
                />
                <Text style={styles.infoText}>
                  Fecha límite: {formatDate(entry.loan.limit_date)}
                </Text>
              </View>

              {isPendingReturn && (
                <View style={styles.infoRow}>
                  <Ionicons
                    name="return-down-back-outline"
                    size={17}
                    color={Colors.textSecondary}
                  />
                  <Text style={styles.infoText}>
                    Registrada: {formatDate(entry.returnRecord.date)}
                  </Text>
                </View>
              )}

              {isPendingReturn ? (
                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    disabled={busyId === actionId}
                    style={[
                      styles.actionButton,
                      styles.confirmButton,
                      busyId === actionId && styles.buttonDisabled,
                    ]}
                    onPress={() => askConfirm(entry)}
                    accessibilityRole="button"
                  >
                    {busyId === actionId ? (
                      <ActivityIndicator color={Colors.textLight} />
                    ) : (
                      <Text style={styles.buttonText}>Confirmar</Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    disabled={busyId === actionId}
                    style={[
                      styles.actionButton,
                      styles.incidenceButton,
                      busyId === actionId && styles.buttonDisabled,
                    ]}
                    onPress={() =>
                      navigation.navigate("CreateIncidence", {
                        returnId: entry.returnRecord.id,
                      })
                    }
                    accessibilityRole="button"
                  >
                    <Text style={styles.buttonText}>Crear incidencia</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  disabled={busyId === actionId}
                  style={[
                    styles.button,
                    busyId === actionId && styles.buttonDisabled,
                  ]}
                  onPress={() => askCreate(entry)}
                  accessibilityRole="button"
                >
                  {busyId === actionId ? (
                    <ActivityIndicator color={Colors.textLight} />
                  ) : (
                    <Text style={styles.buttonText}>Crear devolución</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
    paddingHorizontal: Spacing.lg,
  },

  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.backgroundLight,
  },

  title: {
    ...Typography.heading,
    color: Colors.primaryDark,
    fontSize: 25,
    marginBottom: Spacing.lg,
  },

  filters: {
    flexDirection: "row",
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    padding: 4,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  filter: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Spacing.radiusSmall,
    gap: Spacing.xs,
  },

  filterActive: {
    backgroundColor: Colors.primary,
  },

  filterText: {
    ...Typography.button,
    color: Colors.textSecondary,
    fontSize: 14,
  },

  filterTextActive: {
    color: Colors.textLight,
  },

  count: {
    ...Typography.small,
    color: Colors.textSecondary,
    fontSize: 12,
  },

  countActive: {
    color: Colors.textLight,
  },

  list: {
    paddingBottom: Spacing.xl,
  },

  emptyList: {
    flexGrow: 1,
    justifyContent: "center",
  },

  empty: {
    alignItems: "center",
    padding: Spacing.xl,
  },

  emptyTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    marginTop: Spacing.md,
    textAlign: "center",
  },

  emptyText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.xs,
  },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginTop: Spacing.sm,
  },

  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },

  icon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.backgroundLight,
    alignItems: "center",
    justifyContent: "center",
  },

  details: {
    flex: 1,
    marginLeft: Spacing.md,
  },

  itemName: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 18,
  },

  department: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginTop: 1,
  },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },

  infoText: {
    ...Typography.body,
    color: Colors.text,
    fontSize: 14,
    flexShrink: 1,
  },

  button: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.primary,
    borderRadius: Spacing.radiusSmall,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
  },

  actionsRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },

  actionButton: {
    flex: 1,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Spacing.radiusSmall,
    paddingHorizontal: Spacing.sm,
  },

  confirmButton: {
    backgroundColor: Colors.success,
  },

  incidenceButton: {
    backgroundColor: Colors.warning,
  },

  buttonDisabled: {
    opacity: 0.7,
  },

  buttonText: {
    ...Typography.button,
    color: Colors.textLight,
    fontSize: 14,
  },
});
