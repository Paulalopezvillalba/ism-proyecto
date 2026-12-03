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

  const removePhoto = (index: number) => {
    setPhotos((current) => current.filter((_, i) => i !== index));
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

  const hintText =
    scanState === "success"
      ? "QR validado"
      : scanState === "error" && scanMessage
        ? scanMessage
        : "Apunta al código QR del artículo";

  const scanStep = (
    <>
      <Text style={styles.subtitle}>Escanea el código QR del artículo para validar el préstamo.</Text>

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

  const hasPhotos = photos.length > 0;

  const photoStep = (
    <>
      <View style={styles.stepsRow}>
        <View style={[styles.stepPill, styles.stepPillDone]}>
          <Ionicons name="checkmark" size={14} color={Colors.textLight} />
          <Text style={styles.stepPillText}>QR</Text>
        </View>
        <View style={styles.stepLine} />
        <View
          style={[
            styles.stepPill,
            hasPhotos ? styles.stepPillDone : styles.stepPillActive,
          ]}
        >
          {hasPhotos ? (
            <Ionicons name="checkmark" size={14} color={Colors.textLight} />
          ) : (
            <Text style={[styles.stepPillText, styles.stepPillTextActive]}>2</Text>
          )}
        </View>
        <View style={styles.stepLine} />
        <View
          style={[
            styles.stepPill,
            hasPhotos ? styles.stepPillActive : styles.stepPillPending,
          ]}
        >
          <Text
            style={[
              styles.stepPillText,
              hasPhotos
                ? styles.stepPillTextActive
                : styles.stepPillTextPending,
            ]}
          >
            3
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Fotos del estado</Text>
          <View style={[styles.counterBadge, hasPhotos && styles.counterBadgeDone]}>
            <Text style={[styles.counterText, hasPhotos && styles.counterTextDone]}>
              {photos.length}/{MAX_RETURN_PHOTOS}
            </Text>
          </View>
        </View>

        <Text style={styles.cardHint}>
          Añade entre 1 y {MAX_RETURN_PHOTOS} fotos para documentar cómo devuelves el artículo.
        </Text>

        {photos.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyPhotoBox}
            onPress={() => void takePhoto("camera")}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Añadir primera foto"
          >
            <Ionicons name="camera-outline" size={40} color={Colors.primary} />
            <Text style={styles.emptyPhotoText}>Añade la primera foto</Text>
            <Text style={styles.emptyPhotoHint}>Toca aquí para abrir la cámara</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.photosGrid}>
            {photos.map((uri, index) => (
              <View key={`${index}-${uri.slice(-12)}`} style={styles.photoCell}>
                <Image source={{ uri }} style={styles.thumbnail} resizeMode="cover" />
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => removePhoto(index)}
                  accessibilityRole="button"
                  accessibilityLabel={`Eliminar foto ${index + 1}`}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={14} color={Colors.textLight} />
                </TouchableOpacity>
              </View>
            ))}

            {photos.length < MAX_RETURN_PHOTOS && (
              <TouchableOpacity
                style={styles.addPhotoCell}
                onPress={() => void takePhoto("camera")}
                accessibilityRole="button"
                accessibilityLabel="Añadir otra foto"
              >
                <Ionicons name="add" size={28} color={Colors.primary} />
              </TouchableOpacity>
            )}
          </View>
        )}

        {photos.length < MAX_RETURN_PHOTOS && (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.actionButton, styles.actionCamera]}
              onPress={() => void takePhoto("camera")}
              activeOpacity={0.85}
            >
              <Ionicons name="camera" size={18} color={Colors.textLight} />
              <Text style={styles.actionText}>Cámara</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionButton, styles.actionGallery]}
              onPress={() => void takePhoto("library")}
              activeOpacity={0.85}
            >
              <Ionicons name="images" size={18} color={Colors.primary} />
              <Text style={styles.actionTextGallery}>Galería</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Enviar devolución</Text>
        </View>

        <Text style={styles.cardHint}>
          {photos.length === 0
            ? "Añade al menos una foto para poder crear la devolución."
            : photos.length === 1
              ? "1 foto lista para enviar."
              : `${photos.length} fotos listas para enviar.`}
        </Text>

        <TouchableOpacity
          style={[styles.submitButton, (!photos.length || saving) && styles.disabled]}
          disabled={!photos.length || saving}
          onPress={() => void submit()}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator color={Colors.textLight} />
          ) : (
            <>
              <Ionicons name="paper-plane" size={18} color={Colors.textLight} />
              <Text style={styles.submitText}>Crear devolución</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.submitHint}>
          El administrador revisará las fotos antes de confirmar la recepción.
        </Text>
      </View>
    </>
  );

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <Text style={styles.title} numberOfLines={2}>{eligibility.item.name}</Text>
      {step === "scan" ? scanStep : photoStep}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
    backgroundColor: Colors.backgroundLight,
    gap: Spacing.md,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.backgroundLight,
  },
  title: {
    ...Typography.heading,
    color: Colors.primaryDark,
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  permissionSpinner: {
    marginTop: Spacing.lg,
  },

  cameraWrap: {
    width: "100%",
    height: 380,
    marginTop: Spacing.md,
    borderRadius: Spacing.radiusMedium,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  overlay: {
    ...FILL,
    justifyContent: "center",
    alignItems: "center",
  },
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
  processingText: {
    ...Typography.small,
    color: Colors.textLight,
    marginLeft: Spacing.sm,
  },

  stepsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },
  stepPill: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: Spacing.sm,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 4,
  },
  stepPillDone: {
    backgroundColor: Colors.success,
  },
  stepPillActive: {
    backgroundColor: Colors.primary,
  },
  stepPillPending: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stepPillText: {
    ...Typography.small,
    color: Colors.textLight,
    fontFamily: Typography.button.fontFamily,
  },
  stepPillTextActive: {
    color: Colors.textLight,
  },
  stepPillTextPending: {
    color: Colors.textSecondary,
  },
  stepLine: {
    height: 1,
    flex: 1,
    backgroundColor: Colors.border,
    marginHorizontal: Spacing.xs,
    maxWidth: 60,
  },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusLarge,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 16,
    flex: 1,
  },
  cardHint: {
    ...Typography.small,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  counterBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Spacing.radiusRound,
    backgroundColor: Colors.backgroundLight,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  counterBadgeDone: {
    backgroundColor: Colors.success,
    borderColor: Colors.success,
  },
  counterText: {
    ...Typography.small,
    color: Colors.primaryDark,
    fontFamily: Typography.button.fontFamily,
    fontSize: 11,
  },
  counterTextDone: {
    color: Colors.textLight,
  },

  emptyPhotoBox: {
    marginTop: Spacing.sm,
    minHeight: 180,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: Colors.primary,
    backgroundColor: Colors.backgroundLight,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.lg,
    gap: 4,
  },
  emptyPhotoText: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 15,
    marginTop: Spacing.sm,
  },
  emptyPhotoHint: {
    ...Typography.small,
    color: Colors.textSecondary,
  },
  photosGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  photoCell: {
    width: "31%",
    aspectRatio: 1,
    borderRadius: Spacing.radiusSmall,
    overflow: "hidden",
    backgroundColor: Colors.backgroundLight,
  },
  thumbnail: {
    width: "100%",
    height: "100%",
  },
  removeButton: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  addPhotoCell: {
    width: "31%",
    aspectRatio: 1,
    borderRadius: Spacing.radiusSmall,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: Colors.border,
    backgroundColor: Colors.backgroundLight,
    alignItems: "center",
    justifyContent: "center",
  },

  actionsRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  actionButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: Spacing.radiusMedium,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
  },
  actionCamera: {
    backgroundColor: Colors.primary,
  },
  actionGallery: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  actionText: {
    ...Typography.button,
    color: Colors.textLight,
    fontSize: 14,
  },
  actionTextGallery: {
    ...Typography.button,
    color: Colors.primary,
    fontSize: 14,
  },

  submitButton: {
    minHeight: 52,
    borderRadius: Spacing.radiusMedium,
    backgroundColor: Colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  submitText: {
    ...Typography.button,
    color: Colors.textLight,
  },
  submitHint: {
    ...Typography.small,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.sm,
  },

  button: {
    minHeight: 48,
    backgroundColor: Colors.primary,
    borderRadius: Spacing.radiusMedium,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.md,
    marginTop: Spacing.md,
  },
  buttonText: {
    ...Typography.button,
    color: Colors.textLight,
  },
  disabled: {
    opacity: 0.45,
  },
});