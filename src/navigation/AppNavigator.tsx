
import React from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import LoginScreen from "../screens/auth/LoginScreen";
import RegisterScreen from "../screens/auth/RegisterScreen";
import ForgotPasswordScreen from "../screens/auth/ForgotPasswordScreen";
import ItemDetailScreen from "../screens/shared/ItemDetailScreen";
import ItemFormScreen from "../screens/admin/ItemFormScreen";
import UserDetailScreen from "../screens/admin/UserDetailScreen";
import UsersScreen from "../screens/admin/UsersScreen";
import ExportHistoryScreen from "../screens/admin/ExportHistoryScreen";
import LoanScreen from "../screens/user/LoanScreen";
import ReturnFlowScreen from "../screens/user/ReturnFlowScreen";
import CreateIncidenceScreen from "../screens/admin/CreateIncidenceScreen";
import MainTabNavigator from "./MainTabNavigator";

import { useAuth } from "../context/AuthContext";
import { Colors } from "../theme";

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
};

export type MainStackParamList = {
  Tabs: undefined;
  ItemDetail: { itemId: string; fromScan?: boolean };
  ItemForm: { itemId?: string } | undefined;
  UserDetail: { userId: string };
  Users: undefined;
  ExportHistory: undefined;
  Loan: { itemId: string };
  ReturnFlow: { loanId?: string; returnId?: string; itemId?: string };
  CreateIncidence: { returnId: string };
};

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const MainStack = createNativeStackNavigator<MainStackParamList>();

function AuthNavigator() {
  return (
    <AuthStack.Navigator
      initialRouteName="Login"
      screenOptions={{ headerShown: false }}
    >
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="Register" component={RegisterScreen} />
      <AuthStack.Screen
        name="ForgotPassword"
        component={ForgotPasswordScreen}
      />
    </AuthStack.Navigator>
  );
}

function MainNavigator() {
  const { role } = useAuth();

  return (
    <MainStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: Colors.backgroundLight },
        headerTintColor: Colors.primaryDark,
        headerTitleStyle: { fontFamily: "NunitoSans_800ExtraBold" },
        headerShadowVisible: false,
      }}
    >
      <MainStack.Screen
        name="Tabs"
        component={MainTabNavigator}
        options={{ headerShown: false }}
      />

      <MainStack.Screen
        name="ItemDetail"
        component={ItemDetailScreen}
        options={{ title: "Artículo" }}
      />

      {role === "user" && (
        <>
          <MainStack.Screen
            name="Loan"
            component={LoanScreen}
            options={{
              title: "Realizar préstamo",
              presentation: "modal",
            }}
          />

          <MainStack.Screen
            name="ReturnFlow"
            component={ReturnFlowScreen}
            options={{
              title: "Devolver artículo",
              presentation: "modal",
            }}
          />
        </>
      )}

      {role === "admin" && (
        <>
          <MainStack.Screen
            name="ItemForm"
            component={ItemFormScreen}
            options={{ title: "Artículo" }}
          />

          <MainStack.Screen
            name="UserDetail"
            component={UserDetailScreen}
            options={{ title: "Usuario" }}
          />

          <MainStack.Screen
            name="Users"
            component={UsersScreen}
            options={{ title: "Usuarios" }}
          />

          <MainStack.Screen
            name="ExportHistory"
            component={ExportHistoryScreen}
            options={{ title: "Historial de actividad" }}
          />

          <MainStack.Screen
            name="CreateIncidence"
            component={CreateIncidenceScreen}
            options={{ title: "Crear incidencia" }}
          />
        </>
      )}
    </MainStack.Navigator>
  );
}

export default function AppNavigator() {
  const { firebaseUser, role, loading } = useAuth();

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const isAuthenticated = !!firebaseUser?.emailVerified && role !== null;

  return (
    <NavigationContainer>
      {isAuthenticated ? <MainNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.backgroundLight,
  },
});
