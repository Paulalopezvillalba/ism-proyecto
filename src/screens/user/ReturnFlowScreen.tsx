import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useAuth } from "../../context/AuthContext";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import { beginUserReturn, completeUserReturn, getUserReturnEligibility, type UserReturnEligibility } from "../../services/returnsService";
import { pickItemPhoto } from "../../services/photoService";
import { getItemById, getItemByTag } from "../../services/itemsService";
import { Colors, Spacing, Typography } from "../../theme";

type Props = NativeStackScreenProps<MainStackParamList, "ReturnFlow">;
type Step = "scan" | "photo";

export default function ReturnFlowScreen({ route, navigation }: Props) {
  const { firebaseUser } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [eligibility, setEligibility] = useState<UserReturnEligibility | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("scan");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [returnId, setReturnId] = useState<string | null>(null);
  const scannedRef = useRef(false);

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

  const onScanned = async ({ data }: { data: string }) => {
    if (!eligibility || !firebaseUser?.uid || !route.params.loanId || step !== "scan" || scannedRef.current) return;
    scannedRef.current = true;
    try {
      const scannedItem = await getItemByTag(data.trim());
      if (!scannedItem || scannedItem.id !== eligibility.item.id) {
        Alert.alert("Artículo incorrecto", "El QR no corresponde a este préstamo. Vuelve a escanear el artículo correcto.");
        scannedRef.current = false;
        return;
      }
      const createdReturnId = await beginUserReturn(route.params.loanId, firebaseUser.uid, scannedItem.id);
      setReturnId(createdReturnId);
      setStep("photo");
    } catch {
      Alert.alert("No se pudo iniciar la devolución", "No se pudo validar el QR o registrar el préstamo. Comprueba tu conexión e inténtalo de nuevo.");
      scannedRef.current = false;
      return;
    }
    Alert.alert("Préstamo localizado", "El préstamo se ha marcado como devuelto. Ahora toma o adjunta una foto del estado del artículo.");
  };

  const takePhoto = async (source: "camera" | "library") => {
    try {
      const result = await pickItemPhoto(source);
      if (result) setPhoto(result);
    } catch (error) {
      Alert.alert("No se pudo obtener la foto", error instanceof Error && error.message === "CAMERA_PERMISSION_DENIED" ? "Concede permiso a la cámara para continuar." : "Comprueba los permisos e inténtalo de nuevo.");
    }
  };

  const submit = async () => {
    if (!photo || !firebaseUser?.uid || !route.params.loanId || !returnId || saving) return;
    setSaving(true);
    try {
      await completeUserReturn(route.params.loanId, returnId, firebaseUser.uid, photo);
      Alert.alert("Devolución enviada", "La devolución queda pendiente de confirmación.", [{ text: "Aceptar", onPress: () => navigation.goBack() }]);
    } catch (error) {
      Alert.alert("No se pudo enviar", error instanceof Error ? error.message : "Inténtalo de nuevo.");
    } finally { setSaving(false); }
  };

  if (loading || !eligibility) return <View style={styles.center}><ActivityIndicator size="large" color={Colors.primary} /></View>;

  return <ScrollView contentContainerStyle={styles.container}>
    <Text style={styles.title}>{eligibility.item.name}</Text>
    <Text style={styles.subtitle}>Paso 1 · Escanea el QR de este artículo para validar el préstamo.</Text>
    {step === "scan" ? permission ? permission.granted ? <CameraView style={styles.camera} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={onScanned} /> : <TouchableOpacity style={styles.button} onPress={permission.canAskAgain ? requestPermission : () => Linking.openSettings()}><Text style={styles.buttonText}>{permission.canAskAgain ? "Conceder permiso de cámara" : "Abrir ajustes"}</Text></TouchableOpacity> : <ActivityIndicator size="large" color={Colors.primary} /> : <>
      <Text style={styles.section}>Paso 2 · Foto del estado</Text>
      {photo ? <Image source={{ uri: photo }} style={styles.photo} resizeMode="cover" /> : <View style={styles.photoPlaceholder}><Ionicons name="camera-outline" size={36} color={Colors.primary} /><Text style={styles.muted}>La foto es obligatoria</Text></View>}
      <View style={styles.row}><TouchableOpacity style={[styles.button, styles.half]} onPress={() => void takePhoto("camera")}><Text style={styles.buttonText}>Tomar foto</Text></TouchableOpacity><TouchableOpacity style={[styles.button, styles.half]} onPress={() => void takePhoto("library")}><Text style={styles.buttonText}>Adjuntar foto</Text></TouchableOpacity></View>
      <Text style={styles.section}>Paso 3 · Enviar</Text>
      <TouchableOpacity style={[styles.button, (!photo || saving) && styles.disabled]} disabled={!photo || saving} onPress={() => void submit()}>{saving ? <ActivityIndicator color={Colors.textLight} /> : <Text style={styles.buttonText}>Aceptar devolución</Text>}</TouchableOpacity>
    </>}
  </ScrollView>;
}

const styles = StyleSheet.create({ container: { flexGrow: 1, padding: Spacing.lg, backgroundColor: Colors.backgroundLight }, center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Colors.backgroundLight }, title: { ...Typography.heading, color: Colors.primaryDark }, subtitle: { ...Typography.body, color: Colors.textSecondary, marginTop: Spacing.sm }, section: { ...Typography.subheading, color: Colors.primaryDark, marginTop: Spacing.lg, marginBottom: Spacing.sm }, camera: { width: "100%", height: 360, marginTop: Spacing.md, borderRadius: Spacing.radiusMedium, overflow: "hidden" }, photo: { width: "100%", height: 260, borderRadius: Spacing.radiusMedium }, photoPlaceholder: { height: 180, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: Colors.border, borderRadius: Spacing.radiusMedium, backgroundColor: Colors.surface }, muted: { ...Typography.small, color: Colors.textSecondary, marginTop: Spacing.sm }, row: { flexDirection: "row", gap: Spacing.sm }, half: { flex: 1 }, button: { minHeight: 48, backgroundColor: Colors.primary, borderRadius: Spacing.radiusSmall, alignItems: "center", justifyContent: "center", padding: Spacing.md, marginTop: Spacing.md }, buttonText: { ...Typography.button, color: Colors.textLight }, disabled: { opacity: 0.5 } });
