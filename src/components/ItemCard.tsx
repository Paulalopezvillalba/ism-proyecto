import React from "react";
import { Text, TouchableOpacity, View, StyleSheet } from "react-native";
import type { Item } from "../types/item";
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
      <Text style={styles.meta}>
        {TYPE_LABELS[item.type]} · {DEPARTMENT_LABELS[item.department]}
        {item.exclusive ? " · Exclusivo" : ""}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  name: { ...Typography.subheading, color: Colors.primaryDark, flex: 1, marginRight: Spacing.sm },
  meta: { ...Typography.small, color: Colors.textSecondary, marginTop: Spacing.xs },
  badge: { paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: Spacing.radiusRound },
  badgeText: { ...Typography.small, color: Colors.textLight },
});