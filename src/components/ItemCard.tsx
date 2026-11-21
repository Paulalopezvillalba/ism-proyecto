import React from "react";
import { Text, TouchableOpacity, View, StyleSheet } from "react-native";
import type { Item } from "../types/item";
import ItemImage from "./ItemImage";
import { Colors, Typography, Spacing } from "../theme";
import { DEPARTMENT_LABELS, TYPE_LABELS, STATE_LABELS } from "../utils/labels";

export default function ItemCard({
  item,
  onPress,
}: {
  item: Item;
  onPress: () => void;
}) {
  const available = item.state === "AVAILABLE";

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.8}>
      <ItemImage uri={item.photo} type={item.type} style={styles.thumb} />

      <View style={styles.info}>
        <View style={styles.row}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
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
        <Text style={styles.meta} numberOfLines={1}>
          {item.exclusive ? "Acceso exclusivo" : "Todas las carreras"} · hasta {item.num_days_limit} días
        </Text>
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
  thumb: {
    width: 76,
    height: 76,
    borderRadius: Spacing.radiusSmall,
  },
  info: { flex: 1, marginLeft: Spacing.md, justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  name: { ...Typography.subheading, fontSize: 16, color: Colors.primaryDark, flex: 1, marginRight: Spacing.sm },
  meta: { ...Typography.small, color: Colors.textSecondary, marginTop: 2 },
  badge: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: Spacing.radiusRound },
  badgeText: { ...Typography.small, fontSize: 11, color: Colors.textLight },
});