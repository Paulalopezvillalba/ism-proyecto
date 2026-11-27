import React, { useCallback, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { confirmReturn, getReturnsOverview, type PendingReturnDetails, type ReturnsOverview } from "../../services/returnsService";
import { DEPARTMENT_LABELS } from "../../utils/labels";
import { Colors, Spacing, Typography } from "../../theme";

type Filter = "pending" | "history";
function formatDate(value: unknown): string {
  const date = value instanceof Date ? value : typeof value === "string" || typeof value === "number" ? new Date(value) : value && typeof value === "object" && "toDate" in value && typeof (value as { toDate?: unknown }).toDate === "function" ? (value as { toDate: () => Date }).toDate() : null;
  return date && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" }).format(date) : "Sin fecha";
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
  const load = useCallback(async (refresh = false) => {
    if (!firebaseUser?.uid) return;
    if (refresh) setRefreshing(true);
    try { setOverview(await getReturnsOverview(firebaseUser.uid)); }
    catch (error) { Alert.alert("No se pudieron cargar", error instanceof Error ? error.message : "Inténtalo de nuevo."); }
    finally { setLoading(false); setRefreshing(false); }
  }, [firebaseUser]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const confirm = (entry: PendingReturnDetails) => Alert.alert("Confirmar devolución", `¿Confirmas que has recibido «${entry.item.name}»?`, [
    { text: "Cancelar", style: "cancel" },
    { text: "Confirmar", onPress: () => {
      const adminId = firebaseUser?.uid;
      if (!adminId) return;
      setBusyId(entry.returnRecord.id);
      void confirmReturn(entry.returnRecord, adminId).then(() => load(true)).then(() => Alert.alert("Devolución confirmada", "El artículo ya está disponible en el inventario."))
        .catch((error) => Alert.alert("No se pudo confirmar", error instanceof Error ? error.message : "Inténtalo de nuevo."))
        .finally(() => setBusyId(null));
    } },
  ]);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={Colors.primary} /></View>;
  const entries = filter === "pending" ? overview.returnsToConfirm : overview.confirmedReturns;
  return <View style={[styles.screen, { paddingTop: insets.top + Spacing.md }]}>
    <Text style={styles.title}>Devoluciones</Text>
    <View style={styles.filters}>
      {(["pending", "history"] as const).map((value) => <TouchableOpacity key={value} style={[styles.filter, filter === value && styles.filterActive]} onPress={() => setFilter(value)} accessibilityRole="button">
        <Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{value === "pending" ? `Por confirmar (${overview.returnsToConfirm.length})` : `Historial (${overview.confirmedReturns.length})`}</Text>
      </TouchableOpacity>)}
    </View>
    <FlatList data={entries} keyExtractor={(entry) => entry.returnRecord.id} contentContainerStyle={entries.length ? styles.list : styles.emptyList} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={Colors.primary} />} ListEmptyComponent={<View style={styles.empty}><Ionicons name={filter === "pending" ? "time-outline" : "checkmark-done-outline"} size={44} color={Colors.primaryLight} /><Text style={styles.emptyTitle}>{filter === "pending" ? "No hay devoluciones por confirmar" : "Todavía no hay devoluciones confirmadas"}</Text></View>} renderItem={({ item: entry }) => <View style={styles.card}>
      <Text style={styles.itemName}>{entry.item.name}</Text>
      <Text style={styles.department}>{DEPARTMENT_LABELS[entry.item.department]}</Text>
      {entry.returnRecord.photo ? <Image source={{ uri: entry.returnRecord.photo }} style={styles.photo} resizeMode="cover" /> : <Text style={styles.info}>No hay foto adjunta en este registro.</Text>}
      <Text style={styles.info}>ID de devolución: {entry.returnRecord.id}</Text>
      <Text style={styles.info}>ID de artículo: {entry.returnRecord.id_item ?? entry.item.id}</Text>
      <Text style={styles.info}>Usuario: {entry.userEmail}</Text>
      <Text style={styles.info}>ID de usuario: {entry.loan.id_user}</Text>
      <Text style={styles.info}>ID de préstamo: {entry.loan.id}</Text>
      <Text style={styles.info}>Préstamo iniciado: {formatDate(entry.loan.start_date)}</Text>
      <Text style={styles.info}>Fecha límite: {formatDate(entry.loan.limit_date)}</Text>
      <Text style={styles.info}>Devolución: {formatDate(entry.returnRecord.date)}</Text>
      {entry.returnRecord.photo_uploaded_at && <Text style={styles.info}>Foto adjuntada: {formatDate(entry.returnRecord.photo_uploaded_at)}</Text>}
      {filter === "pending" ? <Text style={styles.pending}>Pendiente de confirmar</Text> : <Text style={styles.info}>Confirmó: {entry.returnRecord.id_admin ?? "Administrador no registrado"}</Text>}
      {filter === "pending" ? <View style={styles.actions}>
        <TouchableOpacity style={[styles.button, busyId === entry.returnRecord.id && styles.disabled]} disabled={busyId === entry.returnRecord.id} onPress={() => confirm(entry)}>{busyId === entry.returnRecord.id ? <ActivityIndicator color={Colors.textLight} /> : <Text style={styles.buttonText}>Confirmar devolución</Text>}</TouchableOpacity>
        <TouchableOpacity style={[styles.button, styles.incidence, busyId === entry.returnRecord.id && styles.disabled]} disabled={busyId === entry.returnRecord.id} onPress={() => navigation.navigate("CreateIncidence", { returnId: entry.returnRecord.id })}><Text style={styles.buttonText}>Crear incidencia</Text></TouchableOpacity>
      </View> : <Text style={styles.confirmed}>Confirmada · {formatDate(entry.returnRecord.confirmed_at ?? entry.returnRecord.date)}</Text>}
    </View>} />
  </View>;
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: Colors.backgroundLight, paddingHorizontal: Spacing.lg }, center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.backgroundLight }, title: { ...Typography.heading, color: Colors.primaryDark, fontSize: 25, marginBottom: Spacing.md }, filters: { flexDirection: "row", backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium, padding: 4, marginBottom: Spacing.sm, borderWidth: 1, borderColor: Colors.border }, filter: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: Spacing.radiusSmall }, filterActive: { backgroundColor: Colors.primary }, filterText: { ...Typography.button, color: Colors.textSecondary, fontSize: 14 }, filterTextActive: { color: Colors.textLight }, list: { paddingBottom: Spacing.xl }, emptyList: { flexGrow: 1, justifyContent: "center" }, empty: { alignItems: "center", padding: Spacing.xl }, emptyTitle: { ...Typography.subheading, color: Colors.primaryDark, marginTop: Spacing.md, textAlign: "center" }, card: { backgroundColor: Colors.surface, borderRadius: Spacing.radiusLarge, borderWidth: 1, borderColor: Colors.border, padding: Spacing.md, marginTop: Spacing.sm }, itemName: { ...Typography.subheading, color: Colors.primaryDark, fontSize: 18 }, department: { ...Typography.small, color: Colors.textSecondary }, photo: { width: "100%", height: 220, borderRadius: Spacing.radiusMedium, marginTop: Spacing.md, marginBottom: Spacing.sm, backgroundColor: Colors.backgroundLight }, info: { ...Typography.body, color: Colors.text, fontSize: 14, marginTop: Spacing.xs }, pending: { ...Typography.button, color: Colors.warning, marginTop: Spacing.md }, actions: { flexDirection: "row", gap: Spacing.sm, marginTop: Spacing.md }, button: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", backgroundColor: Colors.success, borderRadius: Spacing.radiusSmall, paddingHorizontal: Spacing.sm }, incidence: { backgroundColor: Colors.warning }, disabled: { opacity: 0.6 }, buttonText: { ...Typography.button, color: Colors.textLight, fontSize: 13 }, confirmed: { ...Typography.button, color: Colors.success, marginTop: Spacing.md } });
