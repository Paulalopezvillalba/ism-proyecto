import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ItemImage from "./ItemImage";
import type { LoanWithItem } from "../types/loan";
import { getLoanStatus } from "../utils/loans";
import type { LoanStatus } from "../utils/loans";
import { formatDate } from "../utils/dates";
import { Colors, Typography, Spacing } from "../theme";

const STATUS_CHIP: Record<LoanStatus, { text: string; color: string }> = {
  ACTIVE: { text: "En plazo", color: Colors.primary },
  DUE_TODAY: { text: "Vence hoy", color: Colors.warning },
  LATE: { text: "Fuera de plazo", color: Colors.warning },
  OVERDUE: { text: "Margen agotado", color: Colors.error },
  RETURNED: { text: "Devuelto", color: Colors.success },
};

type Props = {
  loan: LoanWithItem;
  userName?: string; // solo en la vista de admin
  onPress?: () => void;
};

export default function LoanCard({ loan, userName, onPress }: Props) {
  const { status, detail } = getLoanStatus(loan);
  const chip = STATUS_CHIP[status];
  const item = loan.item;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      disabled={!onPress || !item}
      activeOpacity={0.8}
    >
      {item ? (
        <ItemImage uri={item.photo} type={item.type} style={styles.thumb} iconSize={28} />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <Ionicons name="cube-outline" size={28} color={Colors.textSecondary} />
        </View>
      )}

      <View style={styles.info}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {item?.name ?? "Artículo eliminado"}
          </Text>
          <View style={[styles.chip, { backgroundColor: chip.color }]}>
            <Text style={styles.chipText}>{chip.text}</Text>
          </View>
        </View>

        {userName && (
          <View style={styles.userRow}>
            <Ionicons name="person-outline" size={14} color={Colors.textSecondary} />
            <Text style={styles.userText} numberOfLines={1}>
              {userName}
            </Text>
          </View>
        )}

        <Text style={styles.line}>Desde: {formatDate(loan.start_date.toDate())}</Text>
        <Text style={styles.line}>Fecha límite: {formatDate(loan.limit_date.toDate())}</Text>
        <Text style={[styles.detail, { color: chip.color }]}>{detail}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    padding: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  thumb: { width: 72, height: 72, borderRadius: Spacing.radiusMedium },
  thumbEmpty: {
    backgroundColor: Colors.backgroundLight,
    justifyContent: "center",
    alignItems: "center",
  },
  info: { flex: 1, marginLeft: Spacing.md },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  name: { ...Typography.subheading, color: Colors.primaryDark, flex: 1, marginRight: Spacing.sm },
  chip: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: Spacing.radiusRound },
  chipText: { ...Typography.small, color: Colors.textLight },
  userRow: { flexDirection: "row", alignItems: "center", marginTop: 2 },
  userText: { ...Typography.small, color: Colors.text, marginLeft: Spacing.xs, flex: 1 },
  line: { ...Typography.small, color: Colors.textSecondary, marginTop: 2 },
  detail: { ...Typography.small, marginTop: Spacing.xs },
});