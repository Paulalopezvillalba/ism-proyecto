import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";

<<<<<<< HEAD
import HomeScreen from "../screens/main/HomeScreen";
import CatalogScreen from "../screens/main/CatalogScreen";
import ScanScreen from "../screens/main/ScanScreen";
import LoansScreen from "../screens/main/LoansScreen";
import ProfileScreen from "../screens/main/ProfileScreen";
import AdminHomeScreen from "../screens/main/AdminHomeScreen";
import { useAuth } from "../context/AuthContext";
=======
import HomeScreen from "../screens/shared/HomeScreen";
import CatalogScreen from "../screens/shared/CatalogScreen";
import ScanScreen from "../screens/shared/ScanScreen";
import LoansScreen from "../screens/shared/LoansScreen";
import ProfileScreen from "../screens/shared/ProfileScreen";
>>>>>>> 0e698cf54cd8ce3af2bbf38019d4795c6f5a1343

import { useAuth } from "../context/AuthContext";
import { Colors, Typography } from "../theme";

export type MainTabParamList = {
  Home: undefined;
  Catalog: undefined;
  Scan: undefined;
  Loans: undefined;
  Profile: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

type IconName = keyof typeof Ionicons.glyphMap;

const TAB_ICONS: Record<keyof MainTabParamList, string> = {
  Home: "home",
  Catalog: "grid",
  Scan: "qr-code",
  Loans: "book",
  Profile: "person",
};

export default function MainTabNavigator() {
<<<<<<< HEAD
  const { accountCollection } = useAuth();
  const isAdmin = accountCollection === "admins";
=======
  const { role } = useAuth();
  const isAdmin = role === "admin";
>>>>>>> 0e698cf54cd8ce3af2bbf38019d4795c6f5a1343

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
<<<<<<< HEAD
      <Tab.Screen name="Home" component={isAdmin ? AdminHomeScreen : HomeScreen} options={{ title: isAdmin ? "Administración" : "Inicio" }} />
      <Tab.Screen name="Catalog" component={CatalogScreen} options={{ title: "Catálogo" }} />
=======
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
>>>>>>> 0e698cf54cd8ce3af2bbf38019d4795c6f5a1343
      <Tab.Screen name="Scan" component={ScanScreen} options={{ title: "Escanear" }} />
      {!isAdmin && <Tab.Screen name="Loans" component={LoansScreen} options={{ title: "Préstamos" }} />}
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: "Perfil" }} />
    </Tab.Navigator>
  );
}
