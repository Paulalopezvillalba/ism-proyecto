import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";

import HomeScreen from "../screens/shared/HomeScreen";
import CatalogScreen from "../screens/shared/CatalogScreen";
import ScanScreen from "../screens/shared/ScanScreen";
import LoansScreen from "../screens/shared/LoansScreen";
import ProfileScreen from "../screens/shared/ProfileScreen";

import { Colors, Typography } from "../theme";

export type MainTabParamList = {
  Home: undefined;
  Catalog: undefined;
  Scan: undefined;
  Loans: undefined;
  Profile: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_ICONS: Record<keyof MainTabParamList, keyof typeof Ionicons.glyphMap> = {
  Home: "home",
  Catalog: "grid",
  Scan: "scan",
  Loans: "book",
  Profile: "person",
};

export default function MainTabNavigator() {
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
          const baseName = TAB_ICONS[route.name];
          const iconName = focused
            ? (baseName as keyof typeof Ionicons.glyphMap)
            : (`${baseName}-outline` as keyof typeof Ionicons.glyphMap);
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: "Inicio" }} />
      <Tab.Screen name="Catalog" component={CatalogScreen} options={{ title: "Catálogo" }} />
      <Tab.Screen name="Scan" component={ScanScreen} options={{ title: "Escanear" }} />
      <Tab.Screen name="Loans" component={LoansScreen} options={{ title: "Préstamos" }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: "Perfil" }} />
    </Tab.Navigator>
  );
}