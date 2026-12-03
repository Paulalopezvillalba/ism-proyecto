import React, { useCallback, useEffect, useRef, useState } from "react";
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
type ScanState = "idle" | "processing" | "success" | "error";

const FILL = {
  position: "absolute" as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};

const SUCCESS_PAUSE_MS = 600;
const ERROR_PAUSE_MS = 1800;

function buzz(type: Haptics.NotificationFeedbackType) {
  void Haptics.notificationAsync(type).catch(() => {});
}

export default function ScanScreen() {
  const navigation = useNavigation<Nav>();
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraOn, setCameraOn] = useState(true);
  const [scanState, setScanState] = useState<ScanState>("idle");
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const lockRef = useRef(false);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      timerRef.current = setTimeout(resolve, ms);
    });

  const resetScan = () => {
    lockRef.current = false;
    setScanState("idle");
    setScanMessage(null);
  };

  useFocusEffect(
    useCallback(() => {
      resetScan();
      setCameraOn(true);
      return () => setCameraOn(false);
    }, [])
  );

  const flashError = async (message: string) => {
    buzz(Haptics.NotificationFeedbackType.Warning);
    setScanState("error");
    setScanMessage(message);
    await wait(ERROR_PAUSE_MS);
    if (mountedRef.current) resetScan();
  };

  const handleScanned = async ({ data }: { data: string }) => {
    if (lockRef.current) return;
    lockRef.current = true;
    setScanState("processing");
    setScanMessage(null);

    const tag = data.trim();
    try {
      const item = tag ? await getItemByTag(tag) : null;

      if (!item) {
        await flashError("QR no reconocido");
        return;
      }

      setScanState("success");
      buzz(Haptics.NotificationFeedbackType.Success);
      await wait(SUCCESS_PAUSE_MS);

      if (mountedRef.current) {
        navigation.navigate("ItemDetail", { itemId: item.id, fromScan: true });
      }
    } catch (e) {
      console.warn("Error buscando el artículo por tag:", e);
      if (!mountedRef.current) return;

      buzz(Haptics.NotificationFeedbackType.Error);
      setScanState("error");
      setScanMessage("No se ha podido consultar el material");
      Alert.alert(
        "Error",
        "No se ha podido consultar el material. Revisa tu conexión.",
        [{ text: "Aceptar", onPress: resetScan }]
      );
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

  const hintText =
    scanState === "success"
      ? "Material encontrado"
      : scanState === "error" && scanMessage
        ? scanMessage
        : "Apunta al código QR del material";

  return (
    <View style={styles.container}>
      {cameraOn && (
        <CameraView
          style={FILL}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={scanState === "idle" ? handleScanned : undefined}
        />
      )}

      <View style={styles.overlay} pointerEvents="none">
        <View
          style={[
            styles.frame,
            scanState === "success" && styles.frameSuccess,
            scanState === "error" && styles.frameError,
          ]}
        >
          {scanState === "success" && (
            <Ionicons name="checkmark-circle" size={72} color={Colors.success} />
          )}
          {scanState === "error" && (
            <Ionicons name="close-circle" size={72} color={Colors.error} />
          )}
        </View>

        <Text
          style={[
            styles.hint,
            scanState === "success" && styles.hintSuccess,
            scanState === "error" && styles.hintError,
          ]}
        >
          {hintText}
        </Text>
      </View>

      {scanState === "processing" && (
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
    justifyContent: "center",
    alignItems: "center",
  },
  frameSuccess: {
    borderColor: Colors.success,
    borderWidth: 4,
  },
  frameError: {
    borderColor: Colors.error,
    borderWidth: 4,
  },
  hint: {
    ...Typography.small,
    color: Colors.textLight,
    marginTop: Spacing.lg,
    maxWidth: "88%",
    textAlign: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Spacing.radiusMedium,
    overflow: "hidden",
  },
  hintSuccess: {
    backgroundColor: "rgba(114,150,90,0.92)",
  },
  hintError: {
    backgroundColor: "rgba(199,92,92,0.92)",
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