import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { useEffect } from "react";
import { probarFirebase } from "./firebaseTest";

export default function App() {

  useEffect(() => {
    probarFirebase();
  }, []);

  return (
    <View>
      <Text>Trady - Prueba Firebase</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
