import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: '#fafafa' },
          headerTitleStyle: { fontSize: 16, fontWeight: '600' },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'LibreIntel' }} />
        <Stack.Screen name="chat/[nodeId]" options={{ title: 'Chat' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="pdf-viewer" options={{ title: 'PDF' }} />
        <Stack.Screen name="preview" options={{ title: 'Preview' }} />
      </Stack>
    </>
  );
}
