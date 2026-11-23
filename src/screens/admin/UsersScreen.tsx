import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator, FlatList, RefreshControl, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { CompositeScreenProps, useFocusEffect } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { MainStackParamList } from "../../navigation/AppNavigator";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import { getAllUsers } from "../../services/usersService";
import type { User } from "../../types/user";
import { DEGREE_LABELS } from "../../utils/labels";
import { Colors, Typography, Spacing } from "../../theme";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "Users">,
  NativeStackScreenProps<MainStackParamList>
>;

export default function UsersScreen({ navigation }: Props) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await getAllUsers();
      setUsers(data);
      setError(null);
    } catch (e) {
      console.warn("Error cargando usuarios:", e);
      setError("No se han podido cargar los usuarios. Comprueba tu conexión.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const filtered = useMemo(() => {
    const text = search.trim().toLowerCase();
    if (!text) return users;
    return users.filter((u) => {
      const full = `${u.name} ${u.lastname}`.toLowerCase();
      return full.includes(text) || u.email.toLowerCase().includes(text);
    });
  }, [users, search]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const renderItem = ({ item }: { item: User }) => {
    const initials = `${item.name[0] ?? ""}${item.lastname[0] ?? ""}`.toUpperCase();
    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => navigation.navigate("UserDetail", { userId: item.id })}
        activeOpacity={0.8}
      >
        <View style={[styles.avatar, item.blocked && styles.avatarBlocked]}>
          <Text style={styles.avatarText}>{initials || "?"}</Text>
        </View>
        <View style={styles.info}>
          <View style={styles.row}>
            <Text style={styles.name} numberOfLines={1}>
              {item.name} {item.lastname}
            </Text>
            {item.blocked && (
              <View style={styles.badgeBlocked}>
                <Ionicons name="lock-closed" size={11} color={Colors.textLight} />
                <Text style={styles.badgeBlockedText}>Bloqueado</Text>
              </View>
            )}
          </View>
          <Text style={styles.email} numberOfLines={1}>{item.email}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {DEGREE_LABELS[item.degree] ?? item.degree} · {item.punishment}{" "}
            {item.punishment === 1 ? "penalización" : "penalizaciones"}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.search}
        placeholder="Buscar por nombre o email"
        placeholderTextColor={Colors.textSecondary}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {error && <Text style={styles.error}>{error}</Text>}
      <Text style={styles.count}>
        {filtered.length} {filtered.length === 1 ? "usuario" : "usuarios"}
      </Text>
      <FlatList
        data={filtered}
        keyExtractor={(u) => u.id}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={Colors.primary}
          />
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {users.length === 0
              ? "Todavía no hay usuarios registrados."
              : "Ningún usuario coincide con la búsqueda."}
          </Text>
        }
        contentContainerStyle={{ paddingBottom: Spacing.lg }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.backgroundLight, padding: Spacing.md },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.backgroundLight },
  search: {
    backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium,
    borderWidth: 1, borderColor: Colors.border, padding: Spacing.md,
    marginBottom: Spacing.sm, fontFamily: Typography.body.fontFamily,
    fontSize: Typography.body.fontSize, color: Colors.text,
  },
  count: { ...Typography.small, color: Colors.textSecondary, marginBottom: Spacing.sm },
  error: { ...Typography.small, color: Colors.error, marginBottom: Spacing.sm },
  empty: { ...Typography.body, color: Colors.textSecondary, textAlign: "center", marginTop: Spacing.xl },
  card: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.surface, borderRadius: Spacing.radiusMedium,
    borderWidth: 1, borderColor: Colors.border, padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.primary,
    justifyContent: "center", alignItems: "center", marginRight: Spacing.md,
  },
  avatarBlocked: { backgroundColor: Colors.error },
  avatarText: { ...Typography.subheading, color: Colors.textLight, fontSize: 15 },
  info: { flex: 1, marginRight: Spacing.sm },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  name: { ...Typography.subheading, fontSize: 15, color: Colors.primaryDark, flex: 1, marginRight: Spacing.sm },
  email: { ...Typography.small, color: Colors.textSecondary, marginTop: 2 },
  meta: { ...Typography.small, color: Colors.textSecondary, marginTop: 2 },
  badgeBlocked: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.error, paddingHorizontal: Spacing.sm, paddingVertical: 2,
    borderRadius: Spacing.radiusRound, marginLeft: Spacing.sm,
  },
  badgeBlockedText: { ...Typography.small, fontSize: 10, color: Colors.textLight, marginLeft: 3 },
});