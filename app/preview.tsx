import React from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { WebView } from 'react-native-webview';

export default function PreviewScreen() {
  const { markdown } = useLocalSearchParams<{ markdown: string }>();

  const html = `<html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{font-family:system-ui;font-size:14px;color:#222;padding:12px;line-height:1.6}
h1{font-size:18px;margin-bottom:8px}h2{font-size:16px;margin:12px 0 6px}
h3{font-size:14px;margin:10px 0 4px}
blockquote{border-left:3px solid #ddd;padding-left:10px;color:#555;margin:6px 0}
hr{border:none;border-top:1px solid #ddd;margin:12px 0}
code{background:#f0f0f0;padding:1px 4px;border-radius:3px;font-size:12px}
pre{background:#f0f0f0;padding:8px;border-radius:4px;overflow-x:auto}
strong{font-weight:600}
</style>
<script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
</head><body>
<div id="content"></div>
<script>
document.getElementById('content').innerHTML = marked.parse(${JSON.stringify(markdown || '')});
</script>
</body></html>`;

  return (
    <View style={s.container}>
      <WebView source={{ html }} style={s.webview} originWhitelist={['*']} />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fafafa' },
  webview: { flex: 1 },
});
