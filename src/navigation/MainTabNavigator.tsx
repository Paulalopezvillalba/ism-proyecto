import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";

import HomeScreen from "../screens/shared/HomeScreen";
import CatalogScreen from "../screens/shared/CatalogScreen";
import ScanScreen from "../screens/shared/ScanScreen";
import UserLoansScreen from "../screens/user/LoansScreen";
import AdminLoansScreen from "../screens/admin/LoansScreen";
import UserProfileScreen from "../screens/user/ProfileScreen";
import AdminProfileScreen from "../screens/admin/ProfileScreen";
import UsersScreen from "../screens/admin/UsersScreen";
import ReturnsScreen from "../screens/admin/ReturnsScreen";

import { useAuth } from "../context/AuthContext";
import { Colors, Typography } from "../theme";

export type MainTabParamList = {
  Home: undefined;
  Catalog: undefined;
  Scan: undefined;
  Loans: undefined;
  Users: undefined;
  Returns: undefined;
  Profile: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

type IconName = keyof typeof Ionicons.glyphMap;

const TAB_ICONS: Record<keyof MainTabParamList, string> = {
  Home: "home",
  Catalog: "grid",
  Scan: "qr-code",
  Loans: "book",
  Users: "people",
  Returns: "return-down-back",
  Profile: "person",
};

export default function MainTabNavigator() {
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const ProfileComponent = isAdmin ? AdminProfileScreen : UserProfileScreen;
  const LoansComponent = isAdmin ? AdminLoansScreen : UserLoansScreen;

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textSecondary,
        tabBarStyle: {
          backgroundColor: Colors.surface,
          borderTopColor: Colors.border,
          borderTopWidth: 1,
          paddingBottom: 4,
          paddingTop: 4,
          height: 60,
        },
        tabBarLabelStyle: {
          fontFamily: Typography.small.fontFamily,
          fontSize: 11,
        },
        tabBarIcon: ({ color, size, focused }) => {
          const base = TAB_ICONS[route.name];
          const name = (focused ? base : `${base}-outline`) as IconName;
          return <Ionicons name={name} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: "Inicio" }} />
      <Tab.Screen
        name="Catalog"
        component={CatalogScreen}
        options={{
          title: isAdmin ? "Inventario" : "Catálogo",
          headerShown: true,
          headerStyle: { backgroundColor: Colors.backgroundLight },
          headerTintColor: Colors.primaryDark,
          headerTitleStyle: { fontFamily: "NunitoSans_800ExtraBold" },
          headerShadowVisible: false,
        }}
      />
      <Tab.Screen name="Scan" component={ScanScreen} options={{ title: "Escanear" }} />

      {/* Para todos: cada rol ve su pantalla (usuario: los suyos, admin: todos) */}
      <Tab.Screen name="Loans" component={LoansComponent} options={{ title: "Préstamos" }} />

      {/* Solo admin */}
      {isAdmin && (
        <Tab.Screen
          name="Users"
          component={UsersScreen}
          options={{
            title: "Usuarios",
            headerShown: true,
            headerStyle: { backgroundColor: Colors.backgroundLight },
            headerTintColor: Colors.primaryDark,
            headerTitleStyle: { fontFamily: "NunitoSans_800ExtraBold" },
            headerShadowVisible: false,
          }}
        />
      )}
      {isAdmin && (
        <Tab.Screen name="Returns" component={ReturnsScreen} options={{ title: "Devoluciones" }} />
      )}

      <Tab.Screen
        name="Profile"
        component={ProfileComponent}
        options={{ title: "Perfil" }}
      />
    </Tab.Navigator>
  );
}