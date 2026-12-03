import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { confirmReturn, getReturnsOverview, type PendingReturnDetails, type ReturnsOverview } from "../../services/returnsService";
import { getLoanReturnDeadline } from "../../services/loansService";
import PhotoViewer, { type ViewerPhoto } from "../../components/PhotoViewer";
import { DEPARTMENT_LABELS } from "../../utils/labels";
import { Colors, Spacing, Typography } from "../../theme";

type Filter = "pending" | "history";

function timestampOf(value: unknown): number {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 0 : value.getTime();
  }
  if (value && typeof value === "object" && "toDate" in value) {
    const toDate = (value as { toDate?: unknown }).toDate;
    if (typeof toDate === "function") {
      const d = toDate.call(value);
      return d instanceof Date && !Number.isNaN(d.getTime()) ? d.getTime() : 0;
    }
  }
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
  }
  return 0;
}

function formatDate(value: unknown): string {
  const ms = timestampOf(value);
  if (!ms) return "Sin fecha";
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

export default function ReturnsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const insets = useSafeAreaInsets();
  const { firebaseUser } = useAuth();
  const [overview, setOverview] = useState<ReturnsOverview>({ loansToReturn: [], returnsToConfirm: [], confirmedReturns: [] });
  const [filter, setFilter] = useState<Filter>("pending");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewer, setViewer] = useState<{ photos: ViewerPhoto[]; index: number }>({ photos: [], index: 0 });

  const load = useCallback(async (refresh = false) => {
    if (!firebaseUser?.uid) return;
    if (refresh) setRefreshing(true);
    try {
      setOverview(await getReturnsOverview(firebaseUser.uid));
    } catch (error) {
      Alert.alert("No se pudieron cargar", error instanceof Error ? error.message : "Inténtalo de nuevo.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [firebaseUser]);

  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => clearInterval(timer);
  }, [load]));

  const openViewer = (entry: PendingReturnDetails, group: "current" | "previous", index: number) => {
    const photos: ViewerPhoto[] = [
      ...entry.currentPhotos.map((uri, i, all) => ({ uri, caption: `Estado devuelto · ${i + 1} de ${all.length}` })),
      ...entry.previousPhotos.map((uri, i, all) => ({ uri, caption: `Devolución anterior · ${i + 1} de ${all.length}` })),
    ];
    setViewer({ photos, index: group === "current" ? index : entry.currentPhotos.length + index });
    setViewerOpen(true);
  };

  const confirm = (entry: PendingReturnDetails) => Alert.alert(
    "Confirmar devolución",
    `¿Confirmas que has recibido «${entry.item.name}»?`,
    [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Confirmar",
        onPress: () => {
          const adminId = firebaseUser?.uid;
          if (!adminId) return;
          setBusyId(entry.returnRecord.id);
          void confirmReturn(entry.returnRecord, adminId)
            .then(() => load(true))
            .then(() => Alert.alert("Devolución confirmada", "El artículo ya está disponible en el inventario."))
            .catch((error) => Alert.alert("No se pudo confirmar", error instanceof Error ? error.message : "Inténtalo de nuevo."))
            .finally(() => setBusyId(null));
        },
      },
    ],
  );

  // Ordena por "Devolución registrada" (returnRecord.date), más reciente primero.
  const entries = useMemo(() => {
    const list = filter === "pending" ? overview.returnsToConfirm : overview.confirmedReturns;
    return [...list].sort((a, b) => timestampOf(b.returnRecord.date) - timestampOf(a.returnRecord.date));
  }, [overview, filter]);

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={Colors.primary} /></View>;
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + Spacing.md }]}>
      <Text style={styles.title}>Devoluciones</Text>
      <View style={styles.filters}>
        {(["pending", "history"] as const).map((value) => (
          <TouchableOpacity
            key={value}
            style={[styles.filter, filter === value && styles.filterActive]}
            onPress={() => { setFilter(value); setExpandedId(null); }}
            accessibilityRole="button"
          >
            <Text style={[styles.filterText, filter === value && styles.filterTextActive]}>
              {value === "pending" ? `Por confirmar (${overview.returnsToConfirm.length})` : `Historial (${overview.confirmedReturns.length})`}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={entries}
        keyExtractor={(entry) => entry.returnRecord.id}
        contentContainerStyle={entries.length ? styles.list : styles.emptyList}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={Colors.primary} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name={filter === "pending" ? "time-outline" : "checkmark-done-outline"} size={42} color={Colors.primaryLight} />
            <Text style={styles.emptyTitle}>{filter === "pending" ? "No hay devoluciones por confirmar" : "Todavía no hay devoluciones confirmadas"}</Text>
          </View>
        }
        renderItem={({ item: entry }) => {
          const expanded = expandedId === entry.returnRecord.id;
          return (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.headingCopy}>
                  <Text style={styles.itemName} numberOfLines={1}>{entry.item.name}</Text>
                  <Text style={styles.department}>{DEPARTMENT_LABELS[entry.item.department]}</Text>
                </View>
                <View style={styles.statusBadge}>
                  <Text style={[styles.statusText, filter === "pending" ? styles.pendingText : styles.confirmedText]}>
                    {filter === "pending" ? "Pendiente" : "Confirmada"}
                  </Text>
                </View>
              </View>

              <Text style={styles.photosTitle}>Estado devuelto <Text style={styles.photoCount}>{entry.currentPhotos.length}</Text></Text>
              {entry.currentPhotos.length ? (
                <>
                  <Text style={styles.photoHint}>Toca una foto para verla en grande</Text>
                  <View style={styles.photoGrid}>
                    {entry.currentPhotos.map((uri, index) => (
                      <TouchableOpacity
                        key={`current-${index}`}
                        onPress={() => openViewer(entry, "current", index)}
                        activeOpacity={0.85}
                        accessibilityRole="imagebutton"
                        accessibilityLabel={`Ver la foto ${index + 1} en grande`}
                      >
                        <Image source={{ uri }} style={styles.photoThumb} resizeMode="cover" />
                        <View style={styles.expandBadge}>
                          <Ionicons name="expand-outline" size={12} color={Colors.textLight} />
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : <Text style={styles.photoEmpty}>Sin fotos adjuntas</Text>}

              <View style={styles.previousBlock}>
                <Text style={styles.previousLabel}>Devolución anterior</Text>
                {entry.previousPhotos.length ? (
                  <View style={styles.photoGrid}>
                    {entry.previousPhotos.map((uri, index) => (
                      <TouchableOpacity
                        key={`previous-${index}`}
                        onPress={() => openViewer(entry, "previous", index)}
                        activeOpacity={0.85}
                        accessibilityRole="imagebutton"
                        accessibilityLabel={`Ver la foto anterior ${index + 1} en grande`}
                      >
                        <Image source={{ uri }} style={styles.photoThumb} resizeMode="cover" />
                        <View style={styles.expandBadge}>
                          <Ionicons name="expand-outline" size={12} color={Colors.textLight} />
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : <Text style={styles.photoEmpty}>Sin fotos previas</Text>}
              </View>

              <View style={styles.summary}>
                <InfoRow label="Usuario" value={entry.userEmail} />
                <InfoRow label="Devolución registrada" value={formatDate(entry.returnRecord.date)} />
              </View>

              <TouchableOpacity
                style={styles.moreButton}
                onPress={() => setExpandedId(expanded ? null : entry.returnRecord.id)}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
              >
                <Text style={styles.moreText}>{expanded ? "Menos información" : "Más información"}</Text>
                <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={17} color={Colors.primary} />
              </TouchableOpacity>

              {expanded && (
                <View style={styles.details}>
                  <InfoRow label="Artículo" value={entry.item.name} />
                  <InfoRow label="ID préstamo" value={entry.loan.id} />
                  <InfoRow label="Inicio del préstamo" value={formatDate(entry.loan.start_date)} />
                  <InfoRow label="Límite del préstamo" value={formatDate(entry.loan.limit_date)} />
                  <InfoRow label="Fin del margen sin penalización" value={formatDate(getLoanReturnDeadline(entry.loan.limit_date.toDate()))} />
                  {entry.loan.late_penalty_applied && <Text style={styles.overdue}>Penalización aplicada por superar el plazo.</Text>}
                  {filter === "history" && <InfoRow label="Correo del administrador" value={entry.confirmedByEmail ?? "No disponible"} />}
                </View>
              )}

              {filter === "pending" ? (
                <View style={styles.actions}>
                  <TouchableOpacity style={[styles.button, busyId === entry.returnRecord.id && styles.disabled]} disabled={busyId === entry.returnRecord.id} onPress={() => confirm(entry)}>
                    {busyId === entry.returnRecord.id ? <ActivityIndicator color={Colors.textLight} /> : <Text style={styles.buttonText}>Confirmar</Text>}
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.button, styles.incidence, busyId === entry.returnRecord.id && styles.disabled]} disabled={busyId === entry.returnRecord.id} onPress={() => navigation.navigate("CreateIncidence", { returnId: entry.returnRecord.id })}>
                    <Text style={styles.buttonText}>Incidencia</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          );
        }}
      />

      <PhotoViewer
        visible={viewerOpen}
        photos={viewer.photos}
        initialIndex={viewer.index}
        onClose={() => setViewerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.backgroundLight, paddingHorizontal: Spacing.lg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.backgroundLight },
  title: { ...Typography.heading, color: Colors.primaryDark, fontSize: 25, marginBottom: Spacing.md },
  filters: { flexDirection: "row", backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium, padding: 4, marginBottom: Spacing.sm, borderWidth: 1, borderColor: Colors.border },
  filter: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: Spacing.radiusSmall },
  filterActive: { backgroundColor: Colors.primary },
  filterText: { ...Typography.button, color: Colors.textSecondary, fontSize: 14 },
  filterTextActive: { color: Colors.textLight },
  list: { paddingBottom: Spacing.xl },
  emptyList: { flexGrow: 1, justifyContent: "center" },
  empty: { alignItems: "center", padding: Spacing.xl },
  emptyTitle: { ...Typography.subheading, color: Colors.primaryDark, marginTop: Spacing.md, textAlign: "center" },
  card: { backgroundColor: Colors.surface, borderRadius: Spacing.radiusLarge, borderWidth: 1, borderColor: Colors.border, padding: Spacing.md, marginTop: Spacing.sm },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm },
  headingCopy: { flex: 1 },
  itemName: { ...Typography.subheading, color: Colors.primaryDark, fontSize: 17 },
  department: { ...Typography.small, color: Colors.textSecondary, marginTop: 1 },
  statusBadge: { paddingHorizontal: Spacing.sm, paddingVertical: 4, borderRadius: Spacing.radiusRound, backgroundColor: Colors.backgroundLight },
  statusText: { ...Typography.small },
  pendingText: { color: Colors.warning },
  confirmedText: { color: Colors.success },
  photosTitle: { ...Typography.button, color: Colors.primaryDark, fontSize: 13, marginTop: Spacing.md },
  photoCount: { color: Colors.textSecondary, fontWeight: "400" },
  photoHint: { ...Typography.small, color: Colors.textSecondary, marginTop: 2 },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs, marginTop: Spacing.xs },
  photoThumb: { width: 82, height: 82, borderRadius: Spacing.radiusSmall, backgroundColor: Colors.backgroundLight },
  expandBadge: { position: "absolute", right: 4, bottom: 4, padding: 3, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.55)" },
  previousBlock: { marginTop: Spacing.md, paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.border },
  previousLabel: { ...Typography.small, color: Colors.textSecondary },
  photoEmpty: { ...Typography.small, color: Colors.textSecondary, marginTop: Spacing.xs },
  summary: { marginTop: Spacing.md, paddingTop: Spacing.xs, borderTopWidth: 1, borderTopColor: Colors.border },
  infoRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: Spacing.md, paddingVertical: 5 },
  infoLabel: { ...Typography.small, color: Colors.textSecondary, flex: 0.9 },
  infoValue: { ...Typography.small, color: Colors.text, flex: 1.3, textAlign: "right" },
  moreButton: { minHeight: 40, marginTop: Spacing.xs, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.xs },
  moreText: { ...Typography.button, color: Colors.primary, fontSize: 13 },
  details: { borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: Spacing.xs },
  overdue: { ...Typography.small, color: Colors.error, paddingVertical: Spacing.xs },
  actions: { flexDirection: "row", gap: Spacing.sm, marginTop: Spacing.sm },
  button: { flex: 1, minHeight: 42, alignItems: "center", justifyContent: "center", backgroundColor: Colors.success, borderRadius: Spacing.radiusSmall, paddingHorizontal: Spacing.sm },
  incidence: { backgroundColor: Colors.warning },
  disabled: { opacity: 0.6 },
  buttonText: { ...Typography.button, color: Colors.textLight, fontSize: 13 },
});