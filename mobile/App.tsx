import React from "react";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Button,
  StyleSheet,
  Text,
  View,
} from "react-native";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://192.168.1.XX:8080";

export default function App() {
  const [message, setMessage] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHello = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/hello`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: { message: string } = await res.json();
      setMessage(data.message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reach Go backend",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHello();
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Health & Wealth</Text>
      <Text style={styles.subtitle}>Hello World (React Native + Expo)</Text>

      <View style={styles.card}>
        {loading ? (
          <ActivityIndicator size="small" />
        ) : error ? (
          <Text style={styles.error}>Backend Error: {error}</Text>
        ) : (
          <Text style={styles.success}>{message}</Text>
        )}
      </View>

      <Button title="Ping Go Backend Again" onPress={fetchHello} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: { fontSize: 28, fontWeight: "700", marginBottom: 6 },
  subtitle: { fontSize: 16, color: "#666", marginBottom: 24 },
  card: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: "#f4f4f5",
    marginBottom: 20,
    minWidth: "80%",
    alignItems: "center",
  },
  success: { fontSize: 16, fontWeight: "600", color: "#15803d" },
  error: { fontSize: 14, color: "#b91c1c", textAlign: "center" },
});
