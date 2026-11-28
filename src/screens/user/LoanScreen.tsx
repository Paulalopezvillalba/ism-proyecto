import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Calendar, LocaleConfig } from "react-native-calendars";
import type { DateData } from "react-native-calendars";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { useAuth } from "../../context/AuthContext";
import { getItemById } from "../../services/itemsService";
import { createLoan, getLoanReturnDeadline, GRACE_DAYS, LOAN_ERROR_MESSAGES } from "../../services/loansService";
import type { LoanErrorCode } from "../../services/loansService";
import ItemImage from "../../components/ItemImage";
import type { Item } from "../../types/item";
import { DEGREE_LABELS } from "../../utils/labels";
import {
  addDays, formatDate, fromDateString, startOfDay, toDateString,
} from "../../utils/dates";
import { Colors, Typography, Spacing } from "../../theme";

LocaleConfig.locales["es"] = {
  monthNames: [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
  ],
  monthNamesShort: [
    "Ene.", "Feb.", "Mar.", "Abr.", "May.", "Jun.",
    "Jul.", "Ago.", "Sep.", "Oct.", "Nov.", "Dic.",
  ],
  dayNames: ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"],
  dayNamesShort: ["Dom.", "Lun.", "Mar.", "Mié.", "Jue.", "Vie.", "Sáb."],
  today: "Hoy",
};
LocaleConfig.defaultLocale = "es";

type Props = NativeStackScreenProps<MainStackParamList, "Loan">;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

export default function LoanScreen({ navigation, route }: Props) {
  const { itemId } = route.params;
  const { userData } = useAuth();

  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);
  const [endDate, setEndDate] = useState<string | null>(null); // "YYYY-MM-DD"
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);

  const today = useMemo(() => startOfDay(new Date()), []);
  const todayStr = toDateString(today);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await getItemById(itemId);
        if (active) setItem(data);
      } catch (e) {
        console.warn("Error cargando artículo:", e);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [itemId]);

  const handleDayPress = (day: DateData) => {
    setEndDate(day.dateString);
    setAccepted(false); // al cambiar la fecha, hay que volver a aceptar la política
  };

  const handleAccept = async () => {
    if (saving || !item || !userData || !endDate || !accepted) return;
    const limitText = formatDate(fromDateString(endDate));

    try {
      setSaving(true);
      await createLoan({
        itemId: item.id,
        userId: userData.id,
        endDate: fromDateString(endDate),
      });
      Alert.alert("Préstamo realizado", `Tienes el artículo hasta el ${limitText}.`, [
        { text: "Aceptar", onPress: () => navigation.popToTop() },
      ]);
    } catch (e: any) {
      const message =
        LOAN_ERROR_MESSAGES[e?.code as LoanErrorCode] ??
        "No se ha podido crear el préstamo. Revisa tu conexión e inténtalo de nuevo.";
      if (!LOAN_ERROR_MESSAGES[e?.code as LoanErrorCode]) {
        console.warn("Error creando préstamo:", e);
      }
      Alert.alert("No se ha podido realizar el préstamo", message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!item || !userData) {
    return (
      <View style={styles.center}>
        <Text style={styles.value}>No se ha podido cargar la información del préstamo.</Text>
      </View>
    );
  }

  const maxDateStr = toDateString(addDays(today, item.num_days_limit));
  const limitText = endDate ? formatDate(fromDateString(endDate)) : "";
  const graceDeadlineText = endDate ? formatDate(getLoanReturnDeadline(fromDateString(endDate))) : "";
  const canSubmit = !!endDate && accepted && !saving;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* ARTÍCULO */}
      <View style={styles.itemCard}>
        <ItemImage uri={item.photo} type={item.type} style={styles.thumb} iconSize={28} />
        <View style={{ flex: 1, marginLeft: Spacing.md }}>
          <Text style={styles.itemName}>{item.name}</Text>
          <Text style={styles.itemSub}>Plazo máximo: {item.num_days_limit} días</Text>
        </View>
      </View>

      {/* DATOS DEL USUARIO (desde el perfil) */}
      <Text style={styles.section}>Tus datos</Text>
      <Row label="Nombre" value={`${userData.name} ${userData.lastname}`} />
      <Row label="Correo" value={userData.email} />
      <Row label="Carrera" value={DEGREE_LABELS[userData.degree]} />

      {/* FECHAS */}
      <Text style={styles.section}>Fecha de inicio</Text>
      <Row label="Hoy (automática)" value={formatDate(today)} />

      <Text style={styles.section}>Fecha de devolución</Text>
      <View style={styles.calendarBox}>
        <Calendar
          firstDay={1}
          minDate={todayStr}
          maxDate={maxDateStr}
          onDayPress={handleDayPress}
          disableAllTouchEventsForDisabledDays
          markedDates={endDate ? { [endDate]: { selected: true } } : {}}
          theme={{
            calendarBackground: Colors.surface,
            todayTextColor: Colors.primary,
            arrowColor: Colors.primary,
            monthTextColor: Colors.primaryDark,
            dayTextColor: Colors.text,
            textDisabledColor: Colors.border,
            selectedDayBackgroundColor: Colors.primary,
            selectedDayTextColor: Colors.textLight,
          }}
        />
      </View>
      <Text style={styles.hint}>
        Puedes elegir como máximo hasta el {formatDate(fromDateString(maxDateStr))}.
      </Text>

      {/* AVISO + ACEPTACIÓN (solo cuando ya hay fecha) */}
      {endDate && (
        <View style={styles.notice}>
          <View style={styles.noticeHeader}>
            <Ionicons name="warning-outline" size={22} color={Colors.warning} />
            <Text style={styles.noticeTitle}>Política de devolución</Text>
          </View>
          <Text style={styles.noticeText}>
            Debes devolver el artículo antes del {limitText}. Si incumples esa fecha, tendrás
            un margen de {GRACE_DAYS} días laborables, hasta el {graceDeadlineText} inclusive.
            Después de esa fecha se aplicará una penalización.
          </Text>

          <TouchableOpacity
            style={styles.checkRow}
            onPress={() => setAccepted((v) => !v)}
            activeOpacity={0.7}
          >
            <Ionicons
              name={accepted ? "checkbox" : "square-outline"}
              size={26}
              color={Colors.primary}
            />
            <Text style={styles.checkText}>Estoy de acuerdo con esta política</Text>
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity
        style={[styles.button, !canSubmit && styles.buttonDisabled]}
        onPress={handleAccept}
        disabled={!canSubmit}
      >
        {saving ? (
          <ActivityIndicator color={Colors.textLight} />
        ) : (
          <Text style={[styles.buttonText, !canSubmit && styles.buttonTextDisabled]}>Aceptar</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: Spacing.lg, paddingBottom: Spacing.xxl, backgroundColor: Colors.backgroundLight, flexGrow: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.backgroundLight, padding: Spacing.lg },
  itemCard: {
    flexDirection: "row", alignItems: "center", padding: Spacing.md, backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.md,
  },
  thumb: { width: 64, height: 64, borderRadius: Spacing.radiusMedium },
  itemName: { ...Typography.subheading, color: Colors.primaryDark },
  itemSub: { ...Typography.small, color: Colors.textSecondary, marginTop: Spacing.xs },
  section: { ...Typography.subheading, fontSize: 14, color: Colors.primaryDark, marginTop: Spacing.lg, marginBottom: Spacing.xs },
  row: { paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border },
  label: { ...Typography.small, color: Colors.textSecondary },
  value: { ...Typography.body, color: Colors.text },
  calendarBox: {
    borderRadius: Spacing.radiusMedium, borderWidth: 1, borderColor: Colors.border,
    overflow: "hidden", marginTop: Spacing.xs,
  },
  hint: { ...Typography.small, color: Colors.textSecondary, marginTop: Spacing.sm },
  notice: {
    marginTop: Spacing.lg, padding: Spacing.md, backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium, borderWidth: 1, borderColor: Colors.warning,
  },
  noticeHeader: { flexDirection: "row", alignItems: "center", marginBottom: Spacing.sm },
  noticeTitle: { ...Typography.subheading, fontSize: 14, color: Colors.primaryDark, marginLeft: Spacing.sm },
  noticeText: { ...Typography.body, color: Colors.text },
  checkRow: { flexDirection: "row", alignItems: "center", marginTop: Spacing.md },
  checkText: { ...Typography.body, color: Colors.text, marginLeft: Spacing.sm, flex: 1 },
  button: {
    backgroundColor: Colors.primary, padding: Spacing.md, borderRadius: Spacing.radiusMedium,
    alignItems: "center", marginTop: Spacing.xl,
  },
  buttonDisabled: { backgroundColor: Colors.border },
  buttonText: { ...Typography.button, color: Colors.textLight },
  buttonTextDisabled: { color: Colors.textSecondary },
});
