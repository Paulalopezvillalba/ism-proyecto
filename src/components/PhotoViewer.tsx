import React, { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors, Spacing, Typography } from "../theme";

export interface ViewerPhoto {
  uri: string;
  caption: string;
}

interface Props {
  visible: boolean;
  photos: ViewerPhoto[];
  initialIndex: number;
  onClose: () => void;
}

export default function PhotoViewer({
  visible,
  photos,
  initialIndex,
  onClose,
}: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<ViewerPhoto>>(null);
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    if (visible) setIndex(initialIndex);
  }, [visible, initialIndex]);

  if (photos.length === 0) return null;

  const last = photos.length - 1;
  const startIndex = Math.min(Math.max(initialIndex, 0), last);

  const handleMomentumEnd = (
    event: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    setIndex(Math.min(Math.max(next, 0), last));
  };

  const goTo = (target: number) => {
    const safe = Math.min(Math.max(target, 0), last);
    listRef.current?.scrollToIndex({ index: safe, animated: true });
    setIndex(safe);
  };

  const current = photos[Math.min(index, last)];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <FlatList
          ref={listRef}
          data={photos}
          keyExtractor={(_, i) => String(i)}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={startIndex}
          getItemLayout={(_, i) => ({
            length: width,
            offset: width * i,
            index: i,
          })}
          onMomentumScrollEnd={handleMomentumEnd}
          renderItem={({ item }) => (
            <ScrollView
              style={{ width, height }}
              contentContainerStyle={{
                width,
                height,
                justifyContent: "center",
                alignItems: "center",
              }}
              maximumZoomScale={4}
              minimumZoomScale={1}
              bouncesZoom
              centerContent
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
            >
              <Image
                source={{ uri: item.uri }}
                style={{ width, height }}
                resizeMode="contain"
              />
            </ScrollView>
          )}
        />

        {/* BARRA SUPERIOR */}
        <View style={[styles.topBar, { paddingTop: insets.top + Spacing.sm }]}>
          <View style={styles.captionBox}>
            <Text style={styles.caption} numberOfLines={1}>
              {current.caption}
            </Text>
            {photos.length > 1 && (
              <Text style={styles.counter}>
                {Math.min(index, last) + 1} / {photos.length}
              </Text>
            )}
          </View>

          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Cerrar visor de fotos"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="close" size={24} color={Colors.textLight} />
          </TouchableOpacity>
        </View>

        {/* FLECHAS */}
        {index > 0 && (
          <TouchableOpacity
            style={[styles.arrow, styles.arrowLeft]}
            onPress={() => goTo(index - 1)}
            accessibilityRole="button"
            accessibilityLabel="Foto anterior"
          >
            <Ionicons name="chevron-back" size={26} color={Colors.textLight} />
          </TouchableOpacity>
        )}
        {index < last && (
          <TouchableOpacity
            style={[styles.arrow, styles.arrowRight]}
            onPress={() => goTo(index + 1)}
            accessibilityRole="button"
            accessibilityLabel="Foto siguiente"
          >
            <Ionicons name="chevron-forward" size={26} color={Colors.textLight} />
          </TouchableOpacity>
        )}

        {/* PIE */}
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + Spacing.md }]}>
          {photos.length > 1 && photos.length <= 10 && (
            <View style={styles.dots}>
              {photos.map((_, i) => (
                <View
                  key={i}
                  style={[styles.dot, i === Math.min(index, last) && styles.dotActive]}
                />
              ))}
            </View>
          )}
          {Platform.OS === "ios" && (
            <Text style={styles.hint}>Pellizca para ampliar</Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "rgba(0,0,0,0.96)" },

  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  captionBox: { flex: 1, marginRight: Spacing.md },
  caption: {
    ...Typography.subheading,
    fontSize: 15,
    color: Colors.textLight,
  },
  counter: {
    ...Typography.small,
    color: Colors.textLight,
    opacity: 0.75,
    marginTop: 2,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },

  arrow: {
    position: "absolute",
    top: "50%",
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  arrowLeft: { left: Spacing.md },
  arrowRight: { right: Spacing.md },

  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    paddingTop: Spacing.sm,
  },
  dots: { flexDirection: "row", gap: 6, marginBottom: Spacing.xs },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  dotActive: { backgroundColor: Colors.textLight },
  hint: {
    ...Typography.small,
    color: Colors.textLight,
    opacity: 0.6,
  },
});