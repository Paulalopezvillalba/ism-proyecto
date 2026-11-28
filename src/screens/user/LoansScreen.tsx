import React, { useMemo, useState } from "react";
import {
  ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import { useAuth } from "../../context/AuthContext";
import { useUserLoans } from "../../hooks/useUserLoans";
import LoanCard from "../../components/LoanCard";
import { isLoanActive } from "../../utils/loans";
import { Colors, Typography, Spacing } from "../../theme";

type Mode = "ACTIVE" | "HISTORY";
type Props = { route: { name: keyof Pick<MainTabParamList, "Loans" | "Returns"> } };

export default function LoansScreen({ route }: Props) {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const insets = useSafeAreaInsets();
  const { userData } = useAuth();
  const { loans, loading, error } = useUserLoans(userData?.id);
  const [mode, setMode] = useState<Mode>("ACTIVE");

  // Activos: primero los que vencen antes. Historial: todos, del más reciente al más antiguo
  const active = useMemo(
    () =>
      loans
        .filter(isLoanActive)
        .sort((a, b) => a.limit_date.toMillis() - b.limit_date.toMillis()),
    [loans]
  );
  const data = mode === "ACTIVE" ? active : loans;

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + Spacing.md }]}>
        <Text style={styles.title}>{route.name === "Returns" ? "Devoluciones" : "Mis préstamos"}</Text>

        <View style={styles.segment}>
          <TouchableOpacity
            style={[styles.segmentBtn, mode === "ACTIVE" && styles.segmentBtnActive]}
            onPress={() => setMode("ACTIVE")}
          >
            <Text style={[styles.segmentText, mode === "ACTIVE" && styles.segmentTextActive]}>
              Activos ({active.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, mode === "HISTORY" && styles.segmentBtnActive]}
            onPress={() => setMode("HISTORY")}
          >
            <Text style={[styles.segmentText, mode === "HISTORY" && styles.segmentTextActive]}>
              Historial ({loans.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>
            No se han podido cargar tus préstamos. Revisa tu conexión e inténtalo de nuevo.
          </Text>
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(l) => l.id}
          contentContainerStyle={styles.list}
          renderItem={({ item: loan }) => (
            <LoanCard
              loan={loan}
              onPress={() => navigation.navigate("ItemDetail", { itemId: loan.id_item })}
              onReturn={mode === "ACTIVE"
                ? () => navigation.navigate("ReturnFlow", { loanId: loan.id })
                : loan.return_status === "AWAITING_PHOTO" && loan.return_id
                  ? () => navigation.navigate("ReturnFlow", { loanId: loan.id, returnId: loan.return_id, itemId: loan.id_item })
                  : undefined}
              returnButtonLabel={mode === "ACTIVE" ? "Devolver artículo" : "Completar foto de devolución"}
            />
          )}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>
                {mode === "ACTIVE"
                  ? "No tienes préstamos activos."
                  : "Todavía no has realizado ningún préstamo."}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.backgroundLight },
  header: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  title: { ...Typography.heading, color: Colors.primaryDark, marginBottom: Spacing.md },
  segment: {
    flexDirection: "row",
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: Spacing.sm,
    alignItems: "center",
    borderRadius: Spacing.radiusMedium,
  },
  segmentBtnActive: { backgroundColor: Colors.primary },
  segmentText: { ...Typography.button, color: Colors.primaryDark },
  segmentTextActive: { color: Colors.textLight },
  list: { padding: Spacing.lg, paddingTop: Spacing.sm, flexGrow: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: Spacing.lg },
  emptyText: { ...Typography.body, color: Colors.textSecondary, textAlign: "center" },
});
