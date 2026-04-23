import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { WebView } from 'react-native-webview';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { loadNodes, saveNodes, loadConfig } from '@/lib/store';
import { addNode, findNode } from '@/lib/tree';
import { generateTitle } from '@/lib/llm';
import { Ionicons } from '@expo/vector-icons';
import { TreeNode } from '@/lib/types';

// PDF.js viewer rendered in WebView — gives us full text selection control
const PDFJS_HTML = `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=3">
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs" type="module"></script>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { background: #525659; overflow-x: hidden; }
#controls {
  position: sticky; top: 0; z-index: 10; background: #333; color: #fff;
  display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 6px; font-size: 14px;
}
#controls button {
  background: #555; color: #fff; border: none; border-radius: 4px;
  padding: 4px 12px; font-size: 14px; cursor: pointer;
}
#viewer { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 8px; }
canvas { max-width: 100%; box-shadow: 0 2px 8px rgba(0,0,0,0.3); background: #fff; }
#fab {
  display: none; position: fixed; bottom: 20px; right: 20px; z-index: 100;
  background: #1a73e8; color: #fff; border: none; border-radius: 28px;
  padding: 12px 20px; font-size: 14px; font-weight: 600;
  box-shadow: 0 4px 12px rgba(0,0,0,0.3); cursor: pointer;
}
#fab.show { display: block; }
.text-layer {
  position: absolute; left: 0; top: 0; overflow: hidden; opacity: 0.3;
  line-height: 1.0;
}
.text-layer > span {
  color: transparent; position: absolute; white-space: pre;
  transform-origin: 0% 0%;
  cursor: text;
}
.text-layer ::selection { background: rgba(0, 0, 255, 0.3); }
.page-container { position: relative; }
</style>
</head>
<body>
<div id="controls">
  <button id="prev">◀</button>
  <span>Page <span id="pageNum">-</span> / <span id="pageCount">-</span></span>
  <button id="next">▶</button>
</div>
<div id="viewer"></div>
<button id="fab">📌 Push to Tree</button>

<script type="module">
import * as pdfjsLib from 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs';

let pdfDoc = null, currentPage = 1, scale = 1.5;
const viewer = document.getElementById('viewer');
const fab = document.getElementById('fab');

window.addEventListener('message', async (e) => {
  if (e.data?.type === 'loadPdf') {
    const data = Uint8Array.from(atob(e.data.base64), c => c.charCodeAt(0));
    pdfDoc = await pdfjsLib.getDocument({ data }).promise;
    document.getElementById('pageCount').textContent = pdfDoc.numPages;
    renderPage(1);
  }
});

async function renderPage(num) {
  currentPage = num;
  document.getElementById('pageNum').textContent = num;
  viewer.innerHTML = '';

  const page = await pdfDoc.getPage(num);
  const viewport = page.getViewport({ scale });

  // Canvas
  const container = document.createElement('div');
  container.className = 'page-container';
  container.style.width = viewport.width + 'px';
  container.style.height = viewport.height + 'px';

  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;
  container.appendChild(canvas);

  // Text layer for selection
  const textContent = await page.getTextContent();
  const textLayer = document.createElement('div');
  textLayer.className = 'text-layer';
  textLayer.style.width = viewport.width + 'px';
  textLayer.style.height = viewport.height + 'px';

  textContent.items.forEach(item => {
    if (!item.str) return;
    const span = document.createElement('span');
    span.textContent = item.str;
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontSize = Math.sqrt(tx[2] * tx[2] + tx[3] * tx[3]);
    span.style.left = tx[4] + 'px';
    span.style.top = (tx[5] - fontSize) + 'px';
    span.style.fontSize = fontSize + 'px';
    span.style.fontFamily = item.fontName || 'sans-serif';
    textLayer.appendChild(span);
  });
  container.appendChild(textLayer);
  viewer.appendChild(container);
}

document.getElementById('prev').onclick = () => { if (currentPage > 1) renderPage(currentPage - 1); };
document.getElementById('next').onclick = () => { if (pdfDoc && currentPage < pdfDoc.numPages) renderPage(currentPage + 1); };

// Text selection → show FAB
document.addEventListener('selectionchange', () => {
  const sel = window.getSelection().toString().trim();
  fab.className = sel.length > 0 ? 'show' : '';
});

fab.onclick = () => {
  const sel = window.getSelection().toString().trim();
  if (sel) {
    window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'push-text',
      text: sel,
      page: currentPage,
    }));
    window.getSelection().removeAllRanges();
    fab.className = '';
  }
};
</script>
</body>
</html>
`;

export default function PdfViewerScreen() {
  const { pinnedId } = useLocalSearchParams<{ pinnedId?: string }>();
  const router = useRouter();
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState('');
  const [nodes, setNodes] = useState<TreeNode[]>([]);
  const webviewRef = React.useRef<WebView>(null);

  useFocusEffect(useCallback(() => { loadNodes().then(setNodes); }, []));

  const pickPdf = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf' });
    if (result.canceled) return;
    const asset = result.assets[0];
    setPdfName(asset.name);
    const base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
    setPdfBase64(base64);
  };

  const injectPdf = () => {
    if (pdfBase64 && webviewRef.current) {
      // Split into chunks to avoid message size limits
      const chunkSize = 512 * 1024; // 512KB chunks
      if (pdfBase64.length <= chunkSize) {
        webviewRef.current.injectJavaScript(
          `window.postMessage({ type: 'loadPdf', base64: '${pdfBase64}' }); true;`
        );
      } else {
        // For large PDFs, send in chunks
        const numChunks = Math.ceil(pdfBase64.length / chunkSize);
        webviewRef.current.injectJavaScript(`window._pdfChunks = []; window._pdfExpected = ${numChunks}; true;`);
        for (let i = 0; i < numChunks; i++) {
          const chunk = pdfBase64.slice(i * chunkSize, (i + 1) * chunkSize);
          webviewRef.current.injectJavaScript(
            `window._pdfChunks.push('${chunk}');
             if (window._pdfChunks.length === window._pdfExpected) {
               window.postMessage({ type: 'loadPdf', base64: window._pdfChunks.join('') });
               delete window._pdfChunks; delete window._pdfExpected;
             } true;`
          );
        }
      }
    }
  };

  const handleMessage = async (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'push-text') {
        const sourceUrl = pdfName ? `file://${pdfName}#page=${data.page}` : '';
        const currentNodes = await loadNodes();
        const parentId = pinnedId || null;
        const { nodes: updated, newNode } = addNode(currentNodes, data.text, parentId, sourceUrl);
        await saveNodes(updated);
        setNodes(updated);

        const cfg = await loadConfig();
        const title = await generateTitle(cfg, data.text);
        if (title) {
          const n = findNode(newNode.id, updated);
          if (n) n.title = title;
          await saveNodes(updated);
        }

        Alert.alert('Pushed to tree', `"${data.text.slice(0, 40)}…"`, [
          { text: 'Stay', style: 'cancel' },
          { text: 'Go to Chat', onPress: () => router.push(`/chat/${newNode.id}`) },
        ]);
      }
    } catch {}
  };

  return (
    <View style={s.container}>
      {!pdfBase64 ? (
        <View style={s.picker}>
          <Ionicons name="document-text" size={64} color="#ccc" />
          <Text style={s.pickerText}>Select a PDF from your device</Text>
          <TouchableOpacity style={s.pickBtn} onPress={pickPdf}>
            <Ionicons name="folder-open" size={20} color="#fff" />
            <Text style={s.pickBtnText}>Choose PDF</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <WebView
          ref={webviewRef}
          source={{ html: PDFJS_HTML }}
          style={s.webview}
          onLoad={injectPdf}
          onMessage={handleMessage}
          javaScriptEnabled
          domStorageEnabled
          originWhitelist={['*']}
          allowFileAccess
          mixedContentMode="always"
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#525659' },
  picker: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fafafa', gap: 16 },
  pickerText: { fontSize: 16, color: '#888' },
  pickBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#1a73e8', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8,
  },
  pickBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  webview: { flex: 1 },
});
