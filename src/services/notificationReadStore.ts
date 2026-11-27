import AsyncStorage from "@react-native-async-storage/async-storage";

const storageKey = (userId: string) => `trady:notifications:read:${userId}`;

export async function loadReadIds(userId: string): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return new Set();

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();

    return new Set(parsed.filter((v): v is string => typeof v === "string"));
  } catch (e) {
    console.warn("No se pudieron leer las notificaciones leídas:", e);
    return new Set();
  }
}

export async function saveReadIds(userId: string, ids: Set<string>): Promise<void> {
  try {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(Array.from(ids)));
  } catch (e) {
    console.warn("No se pudieron guardar las notificaciones leídas:", e);
  }
}