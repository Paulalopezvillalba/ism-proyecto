import React, { useCallback, useState } from "react";
import {
  ActivityIndicator, Alert, ScrollView, StyleSheet,
  Text, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import QRCode from "react-native-qrcode-svg";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { useAuth } from "../../context/AuthContext";
import { deleteItem, getItemById } from "../../services/itemsService";
import ItemImage from "../../components/ItemImage";
import type { Item } from "../../types/item";
import {
  DEGREE_LABELS, DEPARTMENT_LABELS, STATE_LABELS, TYPE_LABELS,
} from "../../utils/labels";
import { Colors, Typography, Spacing } from "../../theme";

type Props = NativeStackScreenProps<MainStackParamList, "ItemDetail">;

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

export default function ItemDetailScreen({ navigation, route }: Props) {
  const { itemId, fromScan } = route.params;
  const { role, userData } = useAuth();
  const insets = useSafeAreaInsets();
  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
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
    }, [itemId])
  );

  const handleDelete = () => {
    if (!item) return;
    if (item.state === "LOANED") {
      Alert.alert("No se puede eliminar", "El artículo está prestado actualmente.");
      return;
    }
    Alert.alert("Eliminar artículo", `¿Eliminar "${item.name}" del inventario?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteItem(item.id);
            navigation.goBack();
          } catch (e) {
            console.warn("Error eliminando:", e);
            Alert.alert("Error", "No se ha podido eliminar el artículo.");
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={styles.center}>
        <Text style={styles.value}>El artículo no existe o no tienes acceso.</Text>
      </View>
    );
  }

  const available = item.state === "AVAILABLE";
  const degreeAllowed =
    !item.exclusive ||
    (!!userData && (item.exclusive_degrees ?? []).includes(userData.degree));
  const canRequest = available && degreeAllowed;
  const blockedReason = !available
    ? "Este artículo está prestado actualmente."
    : !degreeAllowed
    ? "Este artículo es de acceso exclusivo para otras carreras."
    : null;

  // El préstamo solo se puede pedir si el usuario llega desde la pantalla de escanear
  const showLoanOption = role === "user" && !!fromScan;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.container}>
        <ItemImage
          uri={item.photo}
          type={item.type}
          style={styles.hero}
          iconSize={64}
        />

        <View style={styles.titleRow}>
          <Text style={styles.title}>{item.name}</Text>
          <View
            style={[
              styles.badge,
              { backgroundColor: available ? Colors.success : Colors.warning },
            ]}
          >
            <Text style={styles.badgeText}>{STATE_LABELS[item.state]}</Text>
          </View>
        </View>

        <Text style={styles.description}>{item.description || "Sin descripción."}</Text>

        <Row label="Tipo" value={TYPE_LABELS[item.type]} />
        <Row label="Departamento" value={DEPARTMENT_LABELS[item.department]} />
        <Row label="Plazo máximo de préstamo" value={`${item.num_days_limit} días`} />
        <Row
          label="Acceso"
          value={
            item.exclusive
              ? `Exclusivo: ${item.exclusive_degrees.map((d) => DEGREE_LABELS[d]).join(", ")}`
              : "Todas las carreras"
          }
        />

        {/* AVISO: si el usuario viene del catálogo, le explicamos cómo pedirlo (borrable) */}
        {role === "user" && !fromScan && canRequest && (
          <View style={styles.scanHint}>
            <Ionicons name="qr-code-outline" size={20} color={Colors.primary} />
            <Text style={styles.scanHintText}>
              Para pedir este artículo en préstamo, escanea su código QR desde la pestaña Escanear.
            </Text>
          </View>
        )}

        {role === "admin" && (
          <>
            {/* QR con el tag del artículo */}
            <View style={styles.qrCard}>
              <Text style={styles.qrTitle}>Código QR del artículo</Text>
              {item.tag ? (
                <>
                  <View style={styles.qrBox}>
                    <QRCode
                      value={item.tag}
                      size={200}
                      color="#000000"
                      backgroundColor="#FFFFFF"
                      quietZone={10}
                    />
                  </View>
                  <Text style={styles.qrTag}>{item.tag}</Text>
                </>
              ) : (
                <Text style={styles.value}>Este artículo no tiene etiqueta.</Text>
              )}
            </View>

            <View style={styles.actions}>
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => navigation.navigate("ItemForm", { itemId: item.id })}
              >
                <Text style={styles.primaryText}>Editar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.dangerButton} onPress={handleDelete}>
                <Text style={styles.dangerText}>Eliminar</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </ScrollView>

      {/* Botón fijo abajo: solo usuarios que vienen de escanear */}
      {showLoanOption && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.md) }]}>
          {blockedReason && <Text style={styles.footerHint}>{blockedReason}</Text>}
          <TouchableOpacity
            style={[styles.loanButton, !canRequest && styles.loanButtonDisabled]}
            onPress={() => navigation.navigate("Loan", { itemId: item.id })}
            disabled={!canRequest}
          >
            <Text style={[styles.loanText, !canRequest && styles.loanTextDisabled]}>
              Realizar préstamo
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.backgroundLight },
  container: { padding: Spacing.lg, backgroundColor: Colors.backgroundLight, flexGrow: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.backgroundLight, padding: Spacing.lg },
  hero: { width: "100%", height: 220, borderRadius: Spacing.radiusMedium, marginBottom: Spacing.md },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { ...Typography.heading, color: Colors.primaryDark, flex: 1, marginRight: Spacing.sm },
  badge: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderRadius: Spacing.radiusRound },
  badgeText: { ...Typography.small, color: Colors.textLight },
  description: { ...Typography.body, color: Colors.textSecondary, marginVertical: Spacing.md },
  row: { paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border },
  label: { ...Typography.small, color: Colors.textSecondary },
  value: { ...Typography.body, color: Colors.text },
  scanHint: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.lg,
    padding: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  scanHintText: { ...Typography.small, color: Colors.textSecondary, flex: 1, marginLeft: Spacing.sm },
  qrCard: {
    alignItems: "center",
    marginTop: Spacing.lg,
    padding: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  qrTitle: { ...Typography.subheading, fontSize: 14, color: Colors.primaryDark, marginBottom: Spacing.md },
  qrBox: { backgroundColor: "#FFFFFF", padding: Spacing.sm, borderRadius: Spacing.radiusMedium },
  qrTag: { ...Typography.small, color: Colors.textSecondary, marginTop: Spacing.md, letterSpacing: 1 },
  actions: { marginTop: Spacing.xl },
  primaryButton: { backgroundColor: Colors.primary, padding: Spacing.md, borderRadius: Spacing.radiusMedium, alignItems: "center" },
  primaryText: { ...Typography.button, color: Colors.textLight },
  dangerButton: { padding: Spacing.md, borderRadius: Spacing.radiusMedium, alignItems: "center", marginTop: Spacing.sm, borderWidth: 1, borderColor: Colors.error },
  dangerText: { ...Typography.button, color: Colors.error },
  footer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  footerHint: { ...Typography.small, color: Colors.textSecondary, textAlign: "center", marginBottom: Spacing.sm },
  loanButton: { backgroundColor: Colors.primary, padding: Spacing.md, borderRadius: Spacing.radiusMedium, alignItems: "center" },
  loanButtonDisabled: { backgroundColor: Colors.border },
  loanText: { ...Typography.button, color: Colors.textLight },
  loanTextDisabled: { color: Colors.textSecondary },
});