import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../context/AuthContext";
import { createReturn, getReturnCandidates, type ReturnCandidate } from "../../services/returnsService";
import { DEPARTMENT_LABELS } from "../../utils/labels";
import { Colors, Spacing, Typography } from "../../theme";

export default function ReturnsScreen() {
  const { adminData, firebaseUser } = useAuth();
  const [candidates, setCandidates] = useState<ReturnCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creatingId, setCreatingId] = useState<string | null>(null);

  const load = useCallback(async (refresh = false) => {
    const adminId = firebaseUser?.uid;
    if (!adminId) return;
    if (refresh) setRefreshing(true);
    try {
      setCandidates(await getReturnCandidates(adminId));
    } catch (error) {
      Alert.alert("No se pudieron cargar", error instanceof Error ? error.message : "Inténtalo de nuevo.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [firebaseUser?.uid]);

  useEffect(() => {
    const initialLoad = async () => { await load(); };
    void initialLoad();
  }, [load]);

  const onCreate = (candidate: ReturnCandidate) => {
    Alert.alert("Crear devolución", `¿Registrar la devolución de «${candidate.item.name}»?`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Crear", onPress: () => { void (async () => {
        const adminId = firebaseUser?.uid;
        if (!adminId) return;
        setCreatingId(candidate.loan.id);
        try {
          await createReturn(candidate.loan.id, adminId);
          setCandidates((current) => current.filter((entry) => entry.loan.id !== candidate.loan.id));
          Alert.alert("Devolución creada", "La devolución queda pendiente de confirmación.");
        } catch (error) {
          Alert.alert("No se pudo crear", error instanceof Error ? error.message : "Inténtalo de nuevo.");
          await load(true);
        } finally {
          setCreatingId(null);
        }
      })(); } },
    ]);
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={Colors.primary} /></View>;

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Devoluciones</Text>
      <Text style={styles.subtitle}>Préstamos de artículos de {adminData?.departments.map((d) => DEPARTMENT_LABELS[d]).join(", ") || "tus departamentos"}.</Text>
      <FlatList
        data={candidates}
        keyExtractor={(entry) => entry.loan.id}
        contentContainerStyle={candidates.length ? styles.list : styles.emptyList}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={Colors.primary} />}
        ListEmptyComponent={<View style={styles.empty}><Ionicons name="checkmark-done-outline" size={48} color={Colors.primaryLight} /><Text style={styles.emptyTitle}>No hay préstamos pendientes</Text><Text style={styles.subtitle}>Los préstamos de tus departamentos aparecerán aquí.</Text></View>}
        renderItem={({ item: entry }) => (
          <View style={styles.card}>
            <View style={styles.icon}><Ionicons name="cube-outline" size={24} color={Colors.primary} /></View>
            <View style={styles.details}>
              <Text style={styles.itemName}>{entry.item.name}</Text>
              <Text style={styles.meta}>{DEPARTMENT_LABELS[entry.item.department]} · Préstamo {entry.loan.id.slice(0, 8)}</Text>
              <Text style={styles.meta}>Usuario: {entry.loan.id_user}</Text>
            </View>
            <TouchableOpacity disabled={creatingId === entry.loan.id} style={styles.button} onPress={() => onCreate(entry)} accessibilityRole="button" accessibilityLabel={`Crear devolución de ${entry.item.name}`}>
              {creatingId === entry.loan.id ? <ActivityIndicator color={Colors.textLight} /> : <Text style={styles.buttonText}>Devolver</Text>}
            </TouchableOpacity>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.backgroundLight, padding: Spacing.lg, paddingTop: Spacing.xxl },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.backgroundLight },
  title: { ...Typography.heading, color: Colors.primaryDark, fontSize: 24 },
  subtitle: { ...Typography.body, color: Colors.textSecondary, marginTop: Spacing.xs, marginBottom: Spacing.md },
  list: { paddingBottom: Spacing.xl },
  emptyList: { flexGrow: 1, justifyContent: "center" },
  empty: { alignItems: "center", padding: Spacing.xl },
  emptyTitle: { ...Typography.subheading, color: Colors.primaryDark, marginTop: Spacing.md, textAlign: "center" },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium, borderWidth: 1, borderColor: Colors.border, padding: Spacing.md, marginTop: Spacing.sm },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.backgroundLight, alignItems: "center", justifyContent: "center" },
  details: { flex: 1, marginHorizontal: Spacing.sm },
  itemName: { ...Typography.subheading, color: Colors.primaryDark, fontSize: 16 },
  meta: { ...Typography.small, color: Colors.textSecondary, marginTop: 2 },
  button: { backgroundColor: Colors.primary, borderRadius: Spacing.radiusSmall, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, minWidth: 78, alignItems: "center" },
  buttonText: { ...Typography.button, color: Colors.textLight, fontSize: 14 },
});
