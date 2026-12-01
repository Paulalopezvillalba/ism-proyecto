import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, Linking, StyleSheet, Text, TouchableOpacity, View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { getItemByTag } from "../../services/itemsService";
import { Colors, Typography, Spacing } from "../../theme";

type Nav = NativeStackNavigationProp<MainStackParamList>;

const FILL = {
  position: "absolute" as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};

export default function ScanScreen() {
  const navigation = useNavigation<Nav>();
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraOn, setCameraOn] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const lockRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      lockRef.current = false;
      setProcessing(false);
      setSuccess(false);
      setCameraOn(true);
      return () => setCameraOn(false);
    }, [])
  );

  const release = () => {
    lockRef.current = false;
    setProcessing(false);
    setSuccess(false);
  };

  const handleScanned = async ({ data }: { data: string }) => {
    if (lockRef.current) return;
    lockRef.current = true;
    setProcessing(true);

    const tag = data.trim();
    try {
      const item = tag ? await getItemByTag(tag) : null;
      if (!item) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        Alert.alert("QR no reconocido", "Este código no corresponde a ningún material.", [
          { text: "Aceptar", onPress: release },
        ]);
        return;
      }

      // ✅ Éxito: vibración + marco verde + texto
      setSuccess(true);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // Pequeña pausa para que se vea el marco verde antes de navegar
      await new Promise((resolve) => setTimeout(resolve, 500));

      navigation.navigate("ItemDetail", { itemId: item.id, fromScan: true });
    } catch (e) {
      console.warn("Error buscando el artículo por tag:", e);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Error", "No se ha podido consultar el material. Revisa tu conexión.", [
        { text: "Aceptar", onPress: release },
      ]);
    }
  };

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Ionicons name="camera-outline" size={64} color={Colors.primary} />
        <Text style={styles.title}>Permiso de cámara</Text>
        <Text style={styles.subtitle}>
          Necesitamos la cámara para leer el código QR de los materiales.
        </Text>
        <TouchableOpacity
          style={styles.button}
          onPress={permission.canAskAgain ? requestPermission : () => Linking.openSettings()}
        >
          <Text style={styles.buttonText}>
            {permission.canAskAgain ? "Conceder permiso" : "Abrir ajustes"}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {cameraOn && (
        <CameraView
          style={FILL}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={processing ? undefined : handleScanned}
        />
      )}

      <View style={styles.overlay} pointerEvents="none">
        <View
          style={[
            styles.frame,
            success && styles.frameSuccess,
          ]}
        />
        <Text style={styles.hint}>
          {success ? "Material encontrado" : "Apunta al código QR del material"}
        </Text>
      </View>

      {processing && !success && (
        <View style={styles.processing}>
          <ActivityIndicator color={Colors.textLight} />
          <Text style={styles.processingText}>Buscando material…</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  center: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.lg,
  },
  title: { ...Typography.heading, color: Colors.primaryDark, marginTop: Spacing.md },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.sm,
  },
  button: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: Spacing.radiusMedium,
    marginTop: Spacing.lg,
  },
  buttonText: { ...Typography.button, color: Colors.textLight },
  overlay: { ...FILL, justifyContent: "center", alignItems: "center" },
  frame: {
    width: 240,
    height: 240,
    borderWidth: 3,
    borderColor: Colors.textLight,
    borderRadius: Spacing.radiusMedium,
  },
  frameSuccess: {
    borderColor: Colors.success,
    borderWidth: 4,
  },
  hint: {
    ...Typography.small,
    color: Colors.textLight,
    marginTop: Spacing.lg,
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Spacing.radiusMedium,
    overflow: "hidden",
  },
  processing: {
    position: "absolute",
    bottom: Spacing.xxl,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.65)",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Spacing.radiusMedium,
  },
  processingText: { ...Typography.small, color: Colors.textLight, marginLeft: Spacing.sm },
});