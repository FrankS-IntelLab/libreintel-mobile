import React, { useState, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Alert, StyleSheet,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { TreeNode } from '@/lib/types';
import { loadNodes, saveNodes, loadCollapsed, saveCollapsed } from '@/lib/store';
import {
  findNode, removeNode, truncate, formatTime, getLastReadIds, buildExportMd,
} from '@/lib/tree';

export default function HomeScreen() {
  const router = useRouter();
  const [nodes, setNodes] = useState<TreeNode[]>([]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        setNodes(await loadNodes());
        setCollapsed(await loadCollapsed());
      })();
    }, [])
  );

  const { lastRead, prevRead } = getLastReadIds(nodes);

  const handleDelete = (id: string) => {
    Alert.alert('Delete node?', 'This will remove the node and all children.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          const copy = JSON.parse(JSON.stringify(nodes));
          removeNode(id, copy);
          setNodes(copy);
          await saveNodes(copy);
        },
      },
    ]);
  };

  const toggleCollapse = async (id: string) => {
    const next = new Set(collapsed);
    next.has(id) ? next.delete(id) : next.add(id);
    setCollapsed(next);
    await saveCollapsed(next);
  };

  const handlePin = (id: string) => {
    setPinnedId(pinnedId === id ? null : id);
  };

  const importJson = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'application/json' });
      if (result.canceled) return;
      const uri = result.assets[0].uri;
      const content = await FileSystem.readAsStringAsync(uri);
      const imported = JSON.parse(content);
      if (!Array.isArray(imported)) throw new Error('Invalid format');
      const updated = [...nodes, ...imported];
      setNodes(updated);
      await saveNodes(updated);
      Alert.alert('Imported', `${imported.length} tree(s) added.`);
    } catch (e: any) {
      Alert.alert('Import failed', e.message);
    }
  };

  const exportJson = async () => {
    const path = FileSystem.cacheDirectory + `libreintel-export-${new Date().toISOString().slice(0, 10)}.json`;
    await FileSystem.writeAsStringAsync(path, JSON.stringify(nodes, null, 2));
    await Sharing.shareAsync(path, { mimeType: 'application/json' });
  };

  const exportMd = async () => {
    const md = buildExportMd(nodes);
    const path = FileSystem.cacheDirectory + `libreintel-export-${new Date().toISOString().slice(0, 10)}.md`;
    await FileSystem.writeAsStringAsync(path, md);
    await Sharing.shareAsync(path, { mimeType: 'text/markdown' });
  };

  const renderNode = (node: TreeNode, depth: number): React.ReactNode => {
    const isCollapsed = collapsed.has(node.id);
    const isPinned = pinnedId === node.id;
    const isLastRead = lastRead.has(node.id);
    const isPrevRead = prevRead.has(node.id);

    return (
      <View key={node.id}>
        <TouchableOpacity
          style={[
            s.row,
            { paddingLeft: 12 + depth * 16 },
            isPinned && s.rowPinned,
            isLastRead && s.rowLastRead,
            isPrevRead && s.rowPrevRead,
          ]}
          onPress={() => router.push(`/chat/${node.id}`)}
          onLongPress={() => handlePin(node.id)}
        >
          {node.children.length > 0 ? (
            <TouchableOpacity onPress={() => toggleCollapse(node.id)} hitSlop={8}>
              <Text style={s.toggle}>{isCollapsed ? '▶' : '▼'}</Text>
            </TouchableOpacity>
          ) : (
            <Text style={s.toggle}>•</Text>
          )}
          <View style={s.labelWrap}>
            <Text style={s.label} numberOfLines={1}>{node.title}</Text>
            <Text style={s.time}>{formatTime(node.timestamp)}</Text>
          </View>
          {isPinned && <Text style={s.pinBadge}>📌</Text>}
          <TouchableOpacity onPress={() => handleDelete(node.id)} hitSlop={8}>
            <Ionicons name="close-circle-outline" size={18} color="#bbb" />
          </TouchableOpacity>
        </TouchableOpacity>
        {!isCollapsed && node.children.map(c => renderNode(c, depth + 1))}
      </View>
    );
  };

  return (
    <View style={s.container}>
      {pinnedId && (
        <View style={s.pinBar}>
          <Text style={s.pinText}>
            📌 Next push → child of "{truncate(findNode(pinnedId, nodes)?.title || '', 25)}"
          </Text>
          <TouchableOpacity onPress={() => setPinnedId(null)}>
            <Text style={s.unpinBtn}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView style={s.scroll}>
        {nodes.length === 0 ? (
          <Text style={s.hint}>Open a PDF and select text to start exploring.</Text>
        ) : (
          nodes.map(n => renderNode(n, 0))
        )}
      </ScrollView>

      <View style={s.toolbar}>
        <TouchableOpacity style={s.toolBtn} onPress={() => router.push({ pathname: '/pdf-viewer', params: { pinnedId: pinnedId || '' } })}>
          <Ionicons name="document-text" size={22} color="#1a73e8" />
          <Text style={s.toolLabel}>Open PDF</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.toolBtn} onPress={importJson}>
          <Ionicons name="folder-open" size={22} color="#1a73e8" />
          <Text style={s.toolLabel}>Import</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.toolBtn} onPress={exportJson}>
          <Ionicons name="download" size={22} color="#1a73e8" />
          <Text style={s.toolLabel}>JSON</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.toolBtn} onPress={exportMd}>
          <Ionicons name="document" size={22} color="#1a73e8" />
          <Text style={s.toolLabel}>Export</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.toolBtn} onPress={() => router.push('/settings')}>
          <Ionicons name="settings" size={22} color="#1a73e8" />
          <Text style={s.toolLabel}>Settings</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fafafa' },
  scroll: { flex: 1 },
  hint: { padding: 20, color: '#888', textAlign: 'center', fontSize: 14 },
  pinBar: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff8e1',
    borderBottomWidth: 1, borderColor: '#ffe082', padding: 8, gap: 8,
  },
  pinText: { flex: 1, fontSize: 12 },
  unpinBtn: { fontSize: 16, color: '#888', paddingHorizontal: 8 },
  row: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 10,
    paddingRight: 12, gap: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#eee',
  },
  rowPinned: { backgroundColor: '#fff8e1' },
  rowLastRead: { backgroundColor: '#e8f0fe', borderLeftWidth: 3, borderLeftColor: '#1a73e8' },
  rowPrevRead: { backgroundColor: '#f5f9ff', borderLeftWidth: 3, borderLeftColor: '#90caf9' },
  toggle: { fontSize: 10, width: 16, textAlign: 'center', color: '#888' },
  labelWrap: { flex: 1 },
  label: { fontSize: 14, color: '#222' },
  time: { fontSize: 10, color: '#aaa', marginTop: 2 },
  pinBadge: { fontSize: 14 },
  toolbar: {
    flexDirection: 'row', borderTopWidth: 1, borderColor: '#ddd',
    backgroundColor: '#fff', paddingVertical: 8, paddingHorizontal: 4,
  },
  toolBtn: { flex: 1, alignItems: 'center', gap: 2 },
  toolLabel: { fontSize: 10, color: '#1a73e8' },
});
