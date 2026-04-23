import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, ScrollView, TouchableOpacity, Alert, StyleSheet,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { TreeNode, ChatMessage } from '@/lib/types';
import { loadNodes, saveNodes, loadConfig } from '@/lib/store';
import { findNode, getAncestors, truncate, formatTime, addNode } from '@/lib/tree';
import { chatWithLLM, generateTitle } from '@/lib/llm';

export default function ChatScreen() {
  const { nodeId } = useLocalSearchParams<{ nodeId: string }>();
  const router = useRouter();
  const [nodes, setNodes] = useState<TreeNode[]>([]);
  const [node, setNode] = useState<TreeNode | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    (async () => {
      const loaded = await loadNodes();
      setNodes(loaded);
      const found = findNode(nodeId, loaded);
      if (found) {
        found.lastAccessedAt = new Date().toISOString();
        setNode(found);
        setMessages([...found.chatHistory]);
        await saveNodes(loaded);
      }
    })();
  }, [nodeId]);

  const save = async (updated: TreeNode[]) => {
    setNodes(updated);
    await saveNodes(updated);
  };

  const sendMessage = async () => {
    if (!input.trim() || !node) return;
    const question = input.trim();
    setInput('');

    const userMsg: ChatMessage = { role: 'user', content: question, timestamp: new Date().toISOString() };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setThinking(true);

    try {
      const cfg = await loadConfig();
      if (!cfg.url || !cfg.key) {
        const errMsg: ChatMessage = { role: 'assistant', content: '⚠️ Configure your LLM API in Settings first.', timestamp: new Date().toISOString() };
        setMessages([...updated, errMsg]);
        setThinking(false);
        return;
      }

      const ancestors = getAncestors(nodeId, nodes);
      const contextChain = ancestors.map(n => `"${truncate(n.fullText, 200)}"`).join(' → ');
      const systemPrompt = `You are a study assistant. The user is exploring a chain of concepts:\n\nExploration path: ${contextChain}\n\nCurrent focus:\n"${node.fullText}"\n\nAnswer their questions concisely.`;

      const reply = await chatWithLLM(cfg, systemPrompt, updated);
      const assistantMsg: ChatMessage = { role: 'assistant', content: reply, timestamp: new Date().toISOString() };
      const final = [...updated, assistantMsg];
      setMessages(final);

      node.chatHistory = final;
      await save([...nodes]);
    } catch (e: any) {
      const errMsg: ChatMessage = { role: 'assistant', content: `⚠️ ${e.message}`, timestamp: new Date().toISOString() };
      setMessages([...updated, errMsg]);
    }
    setThinking(false);
  };

  const handleBranch = () => {
    Alert.prompt('Branch from this node', 'Enter or paste text to create a child node:', async (text) => {
      if (!text?.trim()) return;
      const { nodes: updated, newNode } = addNode([...nodes], text.trim(), nodeId);
      await save(updated);
      const cfg = await loadConfig();
      const title = await generateTitle(cfg, text.trim());
      if (title) {
        const n = findNode(newNode.id, updated);
        if (n) n.title = title;
        await save([...updated]);
      }
      router.push(`/chat/${newNode.id}`);
    });
  };

  if (!node) return <View style={s.container}><Text style={s.hint}>Loading...</Text></View>;

  const ancestors = getAncestors(nodeId, nodes);
  const breadcrumb = ancestors.map(n => truncate(n.title, 18)).join(' → ');

  // Render markdown/math in WebView
  const renderHtml = (content: string) => {
    const escaped = content
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');
    return `<html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:system-ui;font-size:14px;color:#222;padding:4px;margin:0;word-wrap:break-word}
code{background:#f0f0f0;padding:1px 4px;border-radius:3px;font-size:12px}
pre{background:#f0f0f0;padding:8px;border-radius:4px;overflow-x:auto}</style>
</head><body>${escaped}</body></html>`;
  };

  return (
    <View style={s.container}>
      <Text style={s.breadcrumb} numberOfLines={1}>{breadcrumb}</Text>

      <View style={s.snippet}>
        <Text style={s.snippetText}>{node.fullText}</Text>
        {node.sourceUrl ? <Text style={s.source}>{node.sourceUrl}</Text> : null}
      </View>

      <ScrollView
        ref={scrollRef}
        style={s.messages}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd()}
      >
        {messages.map((m, i) => (
          <View key={i} style={[s.msg, m.role === 'user' ? s.msgUser : s.msgAssistant]}>
            {m.role === 'assistant' ? (
              <WebView
                source={{ html: renderHtml(m.content) }}
                style={s.webview}
                scrollEnabled={false}
                originWhitelist={['*']}
              />
            ) : (
              <Text style={s.msgText}>{m.content}</Text>
            )}
            <Text style={s.msgTime}>{formatTime(m.timestamp)}</Text>
          </View>
        ))}
        {thinking && (
          <View style={[s.msg, s.msgAssistant]}>
            <Text style={s.thinkingText}>Thinking...</Text>
          </View>
        )}
      </ScrollView>

      <View style={s.inputRow}>
        <TextInput
          style={s.input}
          value={input}
          onChangeText={setInput}
          placeholder="Ask about this text..."
          onSubmitEditing={sendMessage}
          returnKeyType="send"
        />
        <TouchableOpacity onPress={handleBranch} style={s.iconBtn}>
          <Text style={{ fontSize: 20 }}>🌿</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={sendMessage} style={s.sendBtn}>
          <Ionicons name="send" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fafafa' },
  hint: { padding: 20, color: '#888', textAlign: 'center' },
  breadcrumb: { fontSize: 11, color: '#888', paddingHorizontal: 12, paddingTop: 8 },
  snippet: {
    backgroundColor: '#e8f0fe', margin: 12, padding: 10, borderRadius: 8,
    maxHeight: 100,
  },
  snippetText: { fontSize: 13, lineHeight: 18, color: '#222' },
  source: { fontSize: 11, color: '#1a73e8', marginTop: 4 },
  messages: { flex: 1, paddingHorizontal: 12 },
  msg: { marginBottom: 8, padding: 10, borderRadius: 8 },
  msgUser: { backgroundColor: '#e3f2fd' },
  msgAssistant: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ddd' },
  msgText: { fontSize: 14, lineHeight: 20, color: '#222' },
  webview: { height: 120, backgroundColor: 'transparent' },
  msgTime: { fontSize: 10, color: '#aaa', textAlign: 'right', marginTop: 4 },
  thinkingText: { color: '#888', fontStyle: 'italic' },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', padding: 8, gap: 6,
    borderTopWidth: 1, borderColor: '#ddd', backgroundColor: '#fff',
  },
  input: {
    flex: 1, borderWidth: 1, borderColor: '#ccc', borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 8, fontSize: 14,
  },
  iconBtn: { padding: 6 },
  sendBtn: {
    backgroundColor: '#1a73e8', borderRadius: 8, padding: 8,
  },
});
