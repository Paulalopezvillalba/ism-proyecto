import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import NfcManager from "react-native-nfc-manager";
import { Colors, Typography, Spacing } from "../../theme";
import { nfcService } from "../../services/nfcService"; 

export default function ScanScreen() {
  const [isScanning, setIsScanning] = useState(false);
  const [scannedUid, setScannedUid] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Limpieza de seguridad: si el usuario cambia de pestaña mientras escanea, liberamos el lector
  useEffect(() => {
    return () => {
      NfcManager.cancelTechnologyRequest().catch(() => {});
    };
  }, []);

  const handleStartScan = async () => {
    if (isScanning) return;

    setIsScanning(true);
    setErrorMsg(null);
    setScannedUid(null);

    try {
      const uid = await nfcService.scanTagUID();

      if (uid) {
        setScannedUid(uid);
      } else {
        setErrorMsg("No se pudo leer la etiqueta o se canceló la lectura.");
      }
    } catch (error) {
      setErrorMsg("Error al iniciar el lector NFC. Comprueba que esté activado.");
    } finally {
      setIsScanning(false);
    }
  };

  const handleCancelScan = async () => {
    try {
      await NfcManager.cancelTechnologyRequest();
    } catch (error) {
      // Ignoramos si ya estaba cerrado
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Círculo principal interactivo */}
      <TouchableOpacity
        style={[
          styles.nfcCircle,
          isScanning && styles.nfcCircleActive,
          scannedUid && styles.nfcCircleSuccess,
        ]}
        onPress={handleStartScan}
        disabled={isScanning}
        activeOpacity={0.8}
      >
        {isScanning ? (
          <ActivityIndicator size="large" color={Colors.primary} />
        ) : (
          <Ionicons
            name={scannedUid ? "checkmark-circle" : "scan"}
            size={80}
            color={Colors.primary}
          />
        )}
      </TouchableOpacity>

      <Text style={styles.title}>
        {isScanning
          ? "Acerca la etiqueta..."
          : scannedUid
          ? "Material detectado"
          : "Escanea un material"}
      </Text>

      <Text style={styles.subtitle}>
        {isScanning
          ? "Mantén la parte superior del móvil pegada a la etiqueta NFC."
          : "Pulsa el botón o el círculo central para activar el lector NFC."}
      </Text>

      {/* Resultado del UID leído (para validación y posterior cruce con Firestore) */}
      {scannedUid && (
        <View style={styles.resultBox}>
          <Text style={styles.resultLabel}>UID DE ETIQUETA:</Text>
          <Text style={styles.resultUid}>{scannedUid}</Text>
        </View>
      )}

      {/* Mensaje de error o cancelación */}
      {errorMsg && (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={18} color="#D32F2F" />
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {/* Botón de acción principal */}
      {!isScanning ? (
        <TouchableOpacity style={styles.button} onPress={handleStartScan}>
          <Ionicons name="radio-outline" size={20} color="#FFFFFF" />
          <Text style={styles.buttonText}>
            {scannedUid ? "Escanear otro material" : "Iniciar escaneo NFC"}
          </Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity style={styles.cancelButton} onPress={handleCancelScan}>
          <Text style={styles.cancelButtonText}>Cancelar lectura</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  nfcCircle: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: Colors.surface,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: Colors.primary,
    marginBottom: Spacing.xl,
  },
  nfcCircleActive: {
    borderWidth: 4,
    opacity: 0.9,
  },
  nfcCircleSuccess: {
    borderWidth: 3,
  },
  title: {
    ...Typography.heading,
    color: Colors.primaryDark,
    textAlign: "center",
    fontSize: 22,
  },
  subtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  resultBox: {
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Spacing.radiusRound,
    borderWidth: 1,
    borderColor: Colors.primary,
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  resultLabel: {
    ...Typography.small,
    color: Colors.textSecondary,
    fontWeight: "600",
  },
  resultUid: {
    ...Typography.heading,
    color: Colors.primaryDark,
    fontSize: 18,
    marginTop: 2,
    letterSpacing: 1,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFEBEE",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Spacing.radiusRound,
    marginBottom: Spacing.lg,
  },
  errorText: {
    ...Typography.small,
    color: "#D32F2F",
    marginLeft: Spacing.xs,
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Spacing.radiusRound,
  },
  buttonText: {
    ...Typography.body,
    color: "#FFFFFF",
    fontWeight: "600",
    marginLeft: Spacing.xs,
  },
  cancelButton: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Spacing.radiusRound,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  cancelButtonText: {
    ...Typography.body,
    color: Colors.textSecondary,
    fontWeight: "600",
  },
});