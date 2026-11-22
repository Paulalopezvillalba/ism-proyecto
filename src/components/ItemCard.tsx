import React from "react";
import { Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Item } from "../types/item";
import ItemImage from "./ItemImage";
import { Colors, Typography, Spacing } from "../theme";
import {
  DEGREE_LABELS,
  DEPARTMENT_LABELS,
  TYPE_LABELS,
  STATE_LABELS,
} from "../utils/labels";

function daysText(n: number) {
  return n === 1 ? "1 día" : `${n} días`;
}

export default function ItemCard({
  item,
  isAdmin,
  onPress,
}: {
  item: Item;
  isAdmin: boolean;
  onPress: () => void;
}) {
  const available = item.state === "AVAILABLE";

  // Admin: ve las carreras concretas. Usuario: solo si es de su carrera o abierto.
  const accessText = item.exclusive
    ? isAdmin
      ? `Solo: ${item.exclusive_degrees.map((d) => DEGREE_LABELS[d] ?? d).join(", ")}`
      : "Para tu carrera"
    : "Abierto a todos";

  return (
    <TouchableOpacity
      style={[styles.card, !available && styles.cardLoaned]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <ItemImage uri={item.photo} type={item.type} style={styles.thumb} />

      <View style={styles.info}>
        <View style={styles.row}>
          <Text style={styles.name} numberOfLines={2}>
            {item.name}
          </Text>
          <View
            style={[
              styles.badge,
              { backgroundColor: available ? Colors.success : Colors.warning },
            ]}
          >
            <Text style={styles.badgeText}>{STATE_LABELS[item.state]}</Text>
          </View>
        </View>

        <Text style={styles.meta} numberOfLines={1}>
          {TYPE_LABELS[item.type]} · {DEPARTMENT_LABELS[item.department]}
        </Text>

        <View style={styles.detailRow}>
          <Ionicons
            name={item.exclusive ? "school-outline" : "people-outline"}
            size={13}
            color={Colors.textSecondary}
          />
          <Text style={styles.detailText} numberOfLines={2}>
            {accessText}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Ionicons name="time-outline" size={13} color={Colors.textSecondary} />
          <Text style={styles.detailText} numberOfLines={1}>
            Préstamo máx. {daysText(item.num_days_limit)}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  cardLoaned: { opacity: 0.72 },
  thumb: {
    width: 84,
    height: 84,
    borderRadius: Spacing.radiusSmall,
  },
  info: { flex: 1, marginLeft: Spacing.md, justifyContent: "center" },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  name: {
    ...Typography.subheading,
    fontSize: 16,
    color: Colors.primaryDark,
    flex: 1,
    marginRight: Spacing.sm,
  },
  meta: { ...Typography.small, color: Colors.textSecondary, marginTop: 2 },
  detailRow: { flexDirection: "row", alignItems: "center", marginTop: 3 },
  detailText: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginLeft: 5,
    flexShrink: 1,
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Spacing.radiusRound,
  },
  badgeText: { ...Typography.small, fontSize: 11, color: Colors.textLight },
});