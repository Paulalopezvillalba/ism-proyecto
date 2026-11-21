import React, { useEffect, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ItemType } from "../types/item";
import { Colors } from "../theme";

type IconName = keyof typeof Ionicons.glyphMap;

const TYPE_ICONS: Record<ItemType, IconName> = {
  LAPTOP: "laptop-outline",
  CAMERA: "camera-outline",
  BOARD: "hardware-chip-outline",
  MICROSCOPE: "flask-outline",
  BOOK: "book-outline",
  DISC: "disc-outline",
  SAFETY_GOGGLES: "glasses-outline",
  HELMET: "construct-outline",
};

interface Props {
  uri?: string;
  type: ItemType;
  style?: StyleProp<ViewStyle>;
  iconSize?: number;
}

export default function ItemImage({ uri, type, style, iconSize = 28 }: Props) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  if (uri && !failed) {
    return (
      <View style={[styles.base, style]}>
        <Image
          source={{ uri }}
          style={styles.image}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      </View>
    );
  }

  return (
    <View style={[styles.base, styles.placeholder, style]}>
      <Ionicons name={TYPE_ICONS[type]} size={iconSize} color={Colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  base: { overflow: "hidden", backgroundColor: Colors.border },
  image: { width: "100%", height: "100%" },
  placeholder: { justifyContent: "center", alignItems: "center" },
});