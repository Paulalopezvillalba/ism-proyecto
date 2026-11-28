import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Calendar, type DateData } from "react-native-calendars";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import {
  createHistoryExport,
  shareHistoryExport,
} from "../../services/exportService";
import { Colors, Spacing, Typography } from "../../theme";
import type { ItemDepartment } from "../../types/item";
import { DEPARTMENT_LABELS } from "../../utils/labels";
import {
  endOfDay,
  fromDateString,
  startOfDay,
  toDateString,
} from "../../utils/dates";

type Preset = "7d" | "30d" | "month" | "year";
type PickerTarget = "from" | "to" | null;

function subtractDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() - days);
  return result;
}

function displayDate(date: Date): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default function ExportHistoryScreen() {
  const insets = useSafeAreaInsets();
  const { adminData, firebaseUser } = useAuth();
  const now = useMemo(() => new Date(), []);

  const [from, setFrom] = useState(() =>
    startOfDay(subtractDays(now, 30))
  );
  const [to, setTo] = useState(() => endOfDay(now));
  const [preset, setPreset] = useState<Preset>("30d");
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [department, setDepartment] = useState<ItemDepartment | undefined>();
  const [includeLoans, setIncludeLoans] = useState(true);
  const [includeReturns, setIncludeReturns] = useState(true);
  const [includeIncidences, setIncludeIncidences] = useState(true);
  const [exporting, setExporting] = useState(false);

  const departments = adminData?.departments ?? [];

  const applyPreset = (value: Preset) => {
    const today = new Date();
    setPreset(value);

    if (value === "7d") {
      setFrom(startOfDay(subtractDays(today, 7)));
    } else if (value === "30d") {
      setFrom(startOfDay(subtractDays(today, 30)));
    } else if (value === "month") {
      setFrom(startOfDay(new Date(today.getFullYear(), today.getMonth(), 1)));
    } else {
      setFrom(startOfDay(new Date(today.getFullYear(), 0, 1)));
    }

    setTo(endOfDay(today));
  };

  const selectDate = (day: DateData) => {
    const selected = fromDateString(day.dateString);

    if (pickerTarget === "from") {
      setFrom(startOfDay(selected));
      if (selected > to) setTo(endOfDay(selected));
    } else if (pickerTarget === "to") {
      setTo(endOfDay(selected));
      if (selected < from) setFrom(startOfDay(selected));
    }

    setPreset("30d");
    setPickerTarget(null);
  };

  const handleExport = async () => {
    if (!firebaseUser?.uid) {
      Alert.alert(
        "Sin sesión",
        "Vuelve a iniciar sesión e inténtalo de nuevo."
      );
      return;
    }

    if (!includeLoans && !includeReturns && !includeIncidences) {
      Alert.alert(
        "Nada que exportar",
        "Selecciona al menos un tipo de actividad."
      );
      return;
    }

    setExporting(true);

    try {
      const result = await createHistoryExport({
        adminId: firebaseUser.uid,
        from,
        to,
        department,
        includeLoans,
        includeReturns,
        includeIncidences,
      });

      await shareHistoryExport(result.uri);

      Alert.alert(
        "Historial exportado",
        `Se han incluido ${result.rowCount} registros en ${result.filename}.`
      );
    } catch (error: unknown) {
      console.warn("No se pudo exportar el historial:", error);
      Alert.alert(
        "No se pudo exportar",
        error instanceof Error ? error.message : "Inténtalo de nuevo."
      );
    } finally {
      setExporting(false);
    }
  };

  const PickerButton = ({
    target,
    label,
    value,
  }: {
    target: Exclude<PickerTarget, null>;
    label: string;
    value: Date;
  }) => (
    <View style={styles.dateField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TouchableOpacity
        style={styles.dateButton}
        onPress={() => setPickerTarget(target)}
        accessibilityRole="button"
      >
        <Ionicons
          name="calendar-outline"
          size={18}
          color={Colors.primary}
        />
        <Text style={styles.dateText}>{displayDate(value)}</Text>
      </TouchableOpacity>
    </View>
  );

  const CheckRow = ({
    checked,
    label,
    onPress,
    icon,
  }: {
    checked: boolean;
    label: string;
    onPress: () => void;
    icon: React.ComponentProps<typeof Ionicons>["name"];
  }) => (
    <TouchableOpacity
      style={styles.checkRow}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
    >
      <View style={styles.checkLabelGroup}>
        <View style={styles.activityIcon}>
          <Ionicons name={icon} size={19} color={Colors.primary} />
        </View>
        <Text style={styles.checkText}>{label}</Text>
      </View>

      <View
        style={[
          styles.checkbox,
          checked && styles.checkboxChecked,
        ]}
      >
        {checked && (
          <Ionicons
            name="checkmark"
            size={15}
            color={Colors.textLight}
          />
        )}
      </View>
    </TouchableOpacity>
  );

  const presetLabels: Record<Preset, string> = {
    "7d": "7 días",
    "30d": "30 días",
    month: "Este mes",
    year: "Este año",
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: insets.top + Spacing.md,
          paddingBottom: insets.bottom + Spacing.xxl,
        },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headingBlock}>
        <View style={styles.headingIcon}>
          <Ionicons
            name="document-text-outline"
            size={25}
            color={Colors.primary}
          />
        </View>
        <View style={styles.headingTextGroup}>
          <Text style={styles.screenTitle}>Exportar historial</Text>
          <Text style={styles.intro}>
            Configura los filtros y genera un informe PDF con la actividad
            de tus departamentos.
          </Text>
        </View>
      </View>

      {/* PERIODO */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeading}>
          <Ionicons
            name="calendar-outline"
            size={19}
            color={Colors.primary}
          />
          <Text style={styles.sectionTitle}>Periodo</Text>
        </View>

        <View style={styles.chips}>
          {(["7d", "30d", "month", "year"] as Preset[]).map((item) => (
            <TouchableOpacity
              key={item}
              onPress={() => applyPreset(item)}
              style={[
                styles.chip,
                preset === item && styles.chipActive,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  preset === item && styles.chipTextActive,
                ]}
              >
                {presetLabels[item]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.dateRow}>
          <PickerButton target="from" label="Desde" value={from} />
          <PickerButton target="to" label="Hasta" value={to} />
        </View>
      </View>

      {/* DEPARTAMENTO */}
      {departments.length > 1 && (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeading}>
            <Ionicons
              name="business-outline"
              size={19}
              color={Colors.primary}
            />
            <Text style={styles.sectionTitle}>Departamento</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.departmentChips}
          >
            <TouchableOpacity
              onPress={() => setDepartment(undefined)}
              style={[
                styles.chip,
                !department && styles.chipActive,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  !department && styles.chipTextActive,
                ]}
              >
                Todos
              </Text>
            </TouchableOpacity>

            {departments.map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() => setDepartment(item)}
                style={[
                  styles.chip,
                  department === item && styles.chipActive,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    department === item && styles.chipTextActive,
                  ]}
                >
                  {DEPARTMENT_LABELS[item]}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* TIPOS DE ACTIVIDAD */}
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeading}>
          <Ionicons
            name="filter-outline"
            size={19}
            color={Colors.primary}
          />
          <Text style={styles.sectionTitle}>Incluir en el informe</Text>
        </View>

        <Text style={styles.sectionDescription}>
          Selecciona los tipos de actividad que quieres incluir.
        </Text>

        <CheckRow
          checked={includeLoans}
          label="Préstamos"
          icon="book-outline"
          onPress={() => setIncludeLoans((value) => !value)}
        />
        <View style={styles.rowDivider} />
        <CheckRow
          checked={includeReturns}
          label="Devoluciones"
          icon="return-down-back-outline"
          onPress={() => setIncludeReturns((value) => !value)}
        />
        <View style={styles.rowDivider} />
        <CheckRow
          checked={includeIncidences}
          label="Incidencias"
          icon="alert-circle-outline"
          onPress={() => setIncludeIncidences((value) => !value)}
        />
      </View>

      {/* INFORMACIÓN */}
      <View style={styles.infoBox}>
        <Ionicons
          name="information-circle-outline"
          size={21}
          color={Colors.primary}
        />
        <Text style={styles.infoText}>
          El informe solo incluirá los departamentos que tienes asignados
          y los registros que coincidan con los filtros seleccionados.
        </Text>
      </View>

      {/* GENERAR PDF */}
      <TouchableOpacity
        style={[
          styles.exportButton,
          exporting && styles.disabled,
        ]}
        disabled={exporting}
        onPress={handleExport}
        accessibilityRole="button"
      >
        {exporting ? (
          <ActivityIndicator color={Colors.textLight} />
        ) : (
          <>
            <Ionicons
              name="document-text-outline"
              size={21}
              color={Colors.textLight}
            />
            <Text style={styles.exportText}>Generar informe PDF</Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={styles.footerText}>
        El documento se generará y podrás compartirlo o guardarlo en tu
        dispositivo.
      </Text>

      {/* SELECTOR DE FECHAS */}
      <Modal
        visible={pickerTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.calendarCard}>
            <View style={styles.calendarHeader}>
              <Text style={styles.calendarTitle}>
                {pickerTarget === "from"
                  ? "Selecciona la fecha inicial"
                  : "Selecciona la fecha final"}
              </Text>
              <TouchableOpacity onPress={() => setPickerTarget(null)}>
                <Ionicons
                  name="close"
                  size={24}
                  color={Colors.primaryDark}
                />
              </TouchableOpacity>
            </View>

            <Calendar
              current={toDateString(
                pickerTarget === "from" ? from : to
              )}
              maxDate={toDateString(new Date())}
              onDayPress={selectDate}
              markedDates={{
                [toDateString(
                  pickerTarget === "from" ? from : to
                )]: {
                  selected: true,
                  selectedColor: Colors.primary,
                },
              }}
              theme={{
                todayTextColor: Colors.primary,
                arrowColor: Colors.primary,
                selectedDayBackgroundColor: Colors.primary,
              }}
            />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },
  container: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  headingBlock: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: Spacing.xs,
  },
  headingIcon: {
    width: 48,
    height: 48,
    borderRadius: Spacing.radiusMedium,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.md,
  },
  headingTextGroup: {
    flex: 1,
  },
  screenTitle: {
    ...Typography.heading,
    color: Colors.primaryDark,
    fontSize: 22,
    marginBottom: 3,
  },
  intro: {
    ...Typography.small,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  sectionCard: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  sectionTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 16,
  },
  sectionDescription: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginTop: -Spacing.sm,
    marginBottom: Spacing.sm,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  departmentChips: {
    flexDirection: "row",
    gap: Spacing.sm,
    paddingBottom: 2,
  },
  chip: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Spacing.radiusRound,
    backgroundColor: Colors.backgroundLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    ...Typography.small,
    color: Colors.primaryDark,
  },
  chipTextActive: {
    color: Colors.textLight,
  },
  dateRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  dateField: {
    flex: 1,
    minWidth: 0,
  },
  fieldLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  dateButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.backgroundLight,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Spacing.radiusMedium,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  dateText: {
    ...Typography.small,
    color: Colors.text,
    flexShrink: 1,
  },
  checkRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
  },
  checkLabelGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  activityIcon: {
    width: 34,
    height: 34,
    borderRadius: Spacing.radiusMedium,
    backgroundColor: Colors.backgroundLight,
    justifyContent: "center",
    alignItems: "center",
  },
  checkbox: {
    width: 23,
    height: 23,
    borderWidth: 2,
    borderColor: Colors.border,
    borderRadius: Spacing.radiusSmall,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  checkText: {
    ...Typography.body,
    color: Colors.primaryDark,
  },
  rowDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginLeft: 46,
  },
  infoBox: {
    flexDirection: "row",
    gap: Spacing.sm,
    alignItems: "flex-start",
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Spacing.radiusMedium,
    padding: Spacing.md,
  },
  infoText: {
    ...Typography.small,
    color: Colors.textSecondary,
    flex: 1,
    lineHeight: 19,
  },
  exportButton: {
    flexDirection: "row",
    gap: Spacing.sm,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.primary,
    borderRadius: Spacing.radiusMedium,
    padding: Spacing.md,
    minHeight: 54,
  },
  disabled: {
    opacity: 0.65,
  },
  exportText: {
    ...Typography.button,
    color: Colors.textLight,
  },
  footerText: {
    ...Typography.small,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: -Spacing.xs,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "center",
    padding: Spacing.lg,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  calendarCard: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    padding: Spacing.md,
  },
  calendarHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.sm,
  },
  calendarTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 16,
    flex: 1,
  },
});
