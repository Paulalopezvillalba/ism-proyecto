import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, Image, Linking, ScrollView, StyleSheet,
  Text, TouchableOpacity, View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useAuth } from "../../context/AuthContext";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import {
  beginUserReturn, completeUserReturn, getUserReturnEligibility,
  type UserReturnEligibility,
} from "../../services/returnsService";
import { MAX_RETURN_PHOTOS, pickItemPhotos } from "../../services/photoService";
import { getItemById, getItemByTag } from "../../services/itemsService";
import { Colors, Spacing, Typography } from "../../theme";

type Props = NativeStackScreenProps<MainStackParamList, "ReturnFlow">;
type Step = "scan" | "photo";
type ScanState = "idle" | "processing" | "success" | "error";

// Equivale a absoluteFill, escrito a mano para evitar el error de StyleSheet
const FILL = {
  position: "absolute" as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};

const SUCCESS_PAUSE_MS = 600; // tiempo que se ve el marco verde antes de pasar al paso 2
const ERROR_PAUSE_MS = 1800;  // tiempo que se ve el marco rojo antes de volver a escanear

// La vibración nunca debe romper el flujo (hay dispositivos sin motor háptico)
function buzz(type: Haptics.NotificationFeedbackType) {
  void Haptics.notificationAsync(type).catch(() => {});
}

export default function ReturnFlowScreen({ route, navigation }: Props) {
  const { firebaseUser } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [eligibility, setEligibility] = useState<UserReturnEligibility | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [step, setStep] = useState<Step>("scan");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [returnId, setReturnId] = useState<string | null>(null);

  const [scanState, setScanState] = useState<ScanState>("idle");
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const scannedRef = useRef(false);
  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!firebaseUser?.uid) return;
    const loadEligibility = route.params.returnId && route.params.itemId
      ? getItemById(route.params.itemId).then((item) => {
        if (!item) throw new Error("El artículo de la devolución ya no existe.");
        return { item };
      })
      : route.params.loanId
        ? getUserReturnEligibility(route.params.loanId, firebaseUser.uid)
        : Promise.reject(new Error("Faltan los datos del préstamo para iniciar la devolución."));
    loadEligibility
      .then((result) => {
        if (!active) return;
        setEligibility(result);
        if (route.params.returnId) {
          setReturnId(route.params.returnId);
          setStep("photo");
        }
      })
      .catch((error) => {
        Alert.alert("No se puede devolver", error instanceof Error ? error.message : "Inténtalo de nuevo.", [{ text: "Volver", onPress: navigation.goBack }]);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [firebaseUser?.uid, navigation, route.params.itemId, route.params.loanId, route.params.returnId]);

  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      timerRef.current = setTimeout(resolve, ms);
    });

  const resetScan = () => {
    scannedRef.current = false;
    setScanState("idle");
    setScanMessage(null);
  };

  // Marco rojo + vibración + mensaje dentro de la cámara; después se vuelve a escanear solo
  const flashError = async (message: string) => {
    buzz(Haptics.NotificationFeedbackType.Warning);
    setScanState("error");
    setScanMessage(message);
    await wait(ERROR_PAUSE_MS);
    if (mountedRef.current) resetScan();
  };

  const onScanned = async ({ data }: { data: string }) => {
    if (!eligibility || !firebaseUser?.uid || !route.params.loanId || step !== "scan" || scannedRef.current) return;
    scannedRef.current = true;
    setScanState("processing");
    setScanMessage(null);

    try {
      const tag = data.trim();
      const scannedItem = tag ? await getItemByTag(tag) : null;

      if (!scannedItem) {
        await flashError("QR no reconocido");
        return;
      }

      if (scannedItem.id !== eligibility.item.id) {
        await flashError(`Ese QR es de otro artículo. Escanea el de «${eligibility.item.name}».`);
        return;
      }

      const createdReturnId = await beginUserReturn(route.params.loanId, firebaseUser.uid, scannedItem.id);
      if (!mountedRef.current) return;

      setReturnId(createdReturnId);

      // ✅ Éxito: marco verde + vibración, y una pausa para que se vea
      setScanState("success");
      buzz(Haptics.NotificationFeedbackType.Success);
      await wait(SUCCESS_PAUSE_MS);

      if (mountedRef.current) setStep("photo");
    } catch (error) {
      console.warn("Error iniciando devolución tras escanear QR:", error);
      if (!mountedRef.current) return;

      buzz(Haptics.NotificationFeedbackType.Error);
      setScanState("error");

      const code = typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : "";
      const message = error instanceof Error ? error.message : "Error desconocido.";
      Alert.alert(
        "No se pudo iniciar la devolución",
        code ? `${code}: ${message}` : message,
        [{ text: "Aceptar", onPress: resetScan }]
      );
    }
  };

  const takePhoto = async (source: "camera" | "library") => {
    const remaining = MAX_RETURN_PHOTOS - photos.length;
    if (remaining <= 0) {
      Alert.alert("Límite alcanzado", `Puedes adjuntar un máximo de ${MAX_RETURN_PHOTOS} fotos por devolución.`);
      return;
    }
    try {
      const result = await pickItemPhotos(source, remaining);
      if (result.length) setPhotos((current) => [...current, ...result].slice(0, MAX_RETURN_PHOTOS));
    } catch (error) {
      Alert.alert("No se pudo obtener la foto", error instanceof Error && error.message === "CAMERA_PERMISSION_DENIED" ? "Concede permiso a la cámara para continuar." : "Comprueba los permisos e inténtalo de nuevo.");
    }
  };

  const submit = async () => {
    if (!photos.length || !firebaseUser?.uid || !route.params.loanId || !returnId || !eligibility?.item.id || saving) return;
    setSaving(true);
    try {
      await completeUserReturn(route.params.loanId, returnId, firebaseUser.uid, eligibility.item.id, photos);
      Alert.alert("Devolución creada", "El administrador ya puede revisar las fotos y confirmar la recepción del artículo.", [{ text: "Aceptar", onPress: () => navigation.goBack() }]);
    } catch (error) {
      Alert.alert("No se pudo enviar", error instanceof Error ? error.message : "Inténtalo de nuevo.");
    } finally { setSaving(false); }
  };

  if (loading || !eligibility) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  // ---------- Paso 1: escanear ----------
  const hintText =
    scanState === "success"
      ? "QR validado"
      : scanState === "error" && scanMessage
        ? scanMessage
        : "Apunta al código QR del artículo";

  const scanStep = (
    <>
      <Text style={styles.subtitle}>Paso 1 · Escanea el QR de este artículo para validar el préstamo.</Text>

      {!permission ? (
        <ActivityIndicator size="large" color={Colors.primary} style={styles.permissionSpinner} />
      ) : !permission.granted ? (
        <TouchableOpacity
          style={styles.button}
          onPress={permission.canAskAgain ? requestPermission : () => Linking.openSettings()}
        >
          <Text style={styles.buttonText}>
            {permission.canAskAgain ? "Conceder permiso de cámara" : "Abrir ajustes"}
          </Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.cameraWrap}>
          <CameraView
            style={FILL}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={scanState === "idle" ? onScanned : undefined}
          />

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
              <Text style={styles.processingText}>Validando QR…</Text>
            </View>
          )}
        </View>
      )}
    </>
  );

  // ---------- Pasos 2 y 3: fotos y envío ----------
  const photoStep = (
    <>
      <View style={styles.validatedChip}>
        <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
        <Text style={styles.validatedText}>QR validado</Text>
      </View>

      <Text style={styles.section}>Paso 2 · Foto del estado</Text>
      <Text style={styles.muted}>Añade entre 1 y {MAX_RETURN_PHOTOS} fotos. {photos.length}/{MAX_RETURN_PHOTOS}</Text>

      {photos.length ? (
        <View style={styles.photos}>
          {photos.map((uri, index) => (
            <TouchableOpacity
              key={`${index}-${uri.slice(-12)}`}
              onPress={() => setPhotos((current) => current.filter((_, i) => i !== index))}
              accessibilityRole="button"
              accessibilityLabel={`Eliminar foto ${index + 1}`}
            >
              <Image source={{ uri }} style={styles.thumbnail} resizeMode="cover" />
              <Text style={styles.removePhoto}>Quitar</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <View style={styles.photoPlaceholder}>
          <Ionicons name="camera-outline" size={36} color={Colors.primary} />
          <Text style={styles.muted}>Todavía no has añadido fotos</Text>
        </View>
      )}

      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.button, styles.half, photos.length >= MAX_RETURN_PHOTOS && styles.disabled]}
          disabled={photos.length >= MAX_RETURN_PHOTOS}
          onPress={() => void takePhoto("camera")}
        >
          <Text style={styles.buttonText}>Tomar foto</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.half, photos.length >= MAX_RETURN_PHOTOS && styles.disabled]}
          disabled={photos.length >= MAX_RETURN_PHOTOS}
          onPress={() => void takePhoto("library")}
        >
          <Text style={styles.buttonText}>Adjuntar foto</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.section}>Paso 3 · Enviar</Text>
      <TouchableOpacity
        style={[styles.button, (!photos.length || saving) && styles.disabled]}
        disabled={!photos.length || saving}
        onPress={() => void submit()}
      >
        {saving ? (
          <ActivityIndicator color={Colors.textLight} />
        ) : (
          <Text style={styles.buttonText}>Crear Devolución</Text>
        )}
      </TouchableOpacity>
    </>
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{eligibility.item.name}</Text>
      {step === "scan" ? scanStep : photoStep}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: Spacing.lg, backgroundColor: Colors.backgroundLight },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Colors.backgroundLight },
  title: { ...Typography.heading, color: Colors.primaryDark },
  subtitle: { ...Typography.body, color: Colors.textSecondary, marginTop: Spacing.sm },
  section: { ...Typography.subheading, color: Colors.primaryDark, marginTop: Spacing.lg, marginBottom: Spacing.sm },
  permissionSpinner: { marginTop: Spacing.lg },

  // Cámara con marco, igual que la pestaña Escanear
  cameraWrap: {
    width: "100%",
    height: 380,
    marginTop: Spacing.md,
    borderRadius: Spacing.radiusMedium,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  overlay: { ...FILL, justifyContent: "center", alignItems: "center" },
  frame: {
    width: 220,
    height: 220,
    borderWidth: 3,
    borderColor: Colors.textLight,
    borderRadius: Spacing.radiusMedium,
    justifyContent: "center",
    alignItems: "center",
  },
  frameSuccess: { borderColor: Colors.success, borderWidth: 4 },
  frameError: { borderColor: Colors.error, borderWidth: 4 },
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
  hintSuccess: { backgroundColor: "rgba(114,150,90,0.92)" },
  hintError: { backgroundColor: "rgba(199,92,92,0.92)" },
  processing: {
    position: "absolute",
    bottom: Spacing.lg,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.65)",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Spacing.radiusMedium,
  },
  processingText: { ...Typography.small, color: Colors.textLight, marginLeft: Spacing.sm },

  // Etiqueta que confirma el paso 1
  validatedChip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: Spacing.xs,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Spacing.radiusRound,
    borderWidth: 1,
    borderColor: Colors.success,
    backgroundColor: Colors.surface,
  },
  validatedText: { ...Typography.small, color: Colors.success, fontFamily: Typography.button.fontFamily },

  photoPlaceholder: { height: 180, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: Colors.border, borderRadius: Spacing.radiusMedium, backgroundColor: Colors.surface },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm, marginTop: Spacing.md },
  thumbnail: { width: 96, height: 96, borderRadius: Spacing.radiusSmall },
  removePhoto: { ...Typography.small, color: Colors.error, textAlign: "center" },
  muted: { ...Typography.small, color: Colors.textSecondary, marginTop: Spacing.sm },
  row: { flexDirection: "row", gap: Spacing.sm },
  half: { flex: 1 },
  button: { minHeight: 48, backgroundColor: Colors.primary, borderRadius: Spacing.radiusSmall, alignItems: "center", justifyContent: "center", padding: Spacing.md, marginTop: Spacing.md },
  buttonText: { ...Typography.button, color: Colors.textLight },
  disabled: { opacity: 0.5 },
});