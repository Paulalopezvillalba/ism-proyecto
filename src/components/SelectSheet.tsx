import React from "react";
import {
  Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors, Typography, Spacing } from "../theme";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface Props<T extends string> {
  visible: boolean;
  title: string;
  allLabel: string;
  allCount?: number;
  options: SelectOption<T>[];
  selected: T[];
  onChange: (values: T[]) => void;
  onClose: () => void;
}

export default function SelectSheet<T extends string>({
  visible, title, allLabel, allCount, options, selected, onChange, onClose,
}: Props<T>) {
  const insets = useSafeAreaInsets();
  const noneSelected = selected.length === 0;

  const toggle = (value: T) => {
    onChange(
      selected.includes(value)
        ? selected.filter((v) => v !== value)
        : [...selected, value]
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.md }]}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Cerrar"
            >
              <Ionicons name="close" size={24} color={Colors.primaryDark} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {/* Todos = sin filtro */}
            <TouchableOpacity
              style={styles.option}
              onPress={() => onChange([])}
              activeOpacity={0.7}
            >
              <View style={styles.optionLeft}>
                <Ionicons
                  name={noneSelected ? "checkbox" : "square-outline"}
                  size={22}
                  color={noneSelected ? Colors.primary : Colors.textSecondary}
                />
                <Text
                  style={[styles.optionLabel, noneSelected && styles.optionLabelSelected]}
                  numberOfLines={1}
                >
                  {allLabel}
                </Text>
              </View>
              {allCount !== undefined && (
                <Text style={styles.optionCount}>{allCount}</Text>
              )}
            </TouchableOpacity>

            {options.map((opt) => {
              const isSelected = selected.includes(opt.value);
              const disabled = opt.count === 0 && !isSelected;

              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.option, disabled && styles.optionDisabled]}
                  onPress={() => toggle(opt.value)}
                  disabled={disabled}
                  activeOpacity={0.7}
                >
                  <View style={styles.optionLeft}>
                    <Ionicons
                      name={isSelected ? "checkbox" : "square-outline"}
                      size={22}
                      color={isSelected ? Colors.primary : Colors.textSecondary}
                    />
                    <Text
                      style={[styles.optionLabel, isSelected && styles.optionLabelSelected]}
                      numberOfLines={1}
                    >
                      {opt.label}
                    </Text>
                  </View>
                  {opt.count !== undefined && (
                    <Text style={styles.optionCount}>{opt.count}</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.clearBtn, noneSelected && { opacity: 0.4 }]}
              onPress={() => onChange([])}
              disabled={noneSelected}
            >
              <Text style={styles.clearText}>Limpiar</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
              <Text style={styles.doneText}>
                {noneSelected ? "Listo" : `Listo (${selected.length})`}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Spacing.radiusLarge,
    borderTopRightRadius: Spacing.radiusLarge,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    maxHeight: "80%",
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  title: { ...Typography.subheading, color: Colors.primaryDark },
  list: { flexGrow: 0 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  optionDisabled: { opacity: 0.4 },
  optionLeft: { flexDirection: "row", alignItems: "center", flex: 1, marginRight: Spacing.sm },
  optionLabel: { ...Typography.body, color: Colors.text, marginLeft: Spacing.md, flexShrink: 1 },
  optionLabelSelected: {
    color: Colors.primary,
    fontFamily: Typography.button.fontFamily,
  },
  optionCount: { ...Typography.small, color: Colors.textSecondary },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.md,
  },
  clearBtn: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: Spacing.sm,
  },
  clearText: { ...Typography.button, color: Colors.textSecondary },
  doneBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: Spacing.md,
    borderRadius: Spacing.radiusMedium,
    backgroundColor: Colors.primary,
  },
  doneText: { ...Typography.button, color: Colors.textLight },
});