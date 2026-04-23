import AsyncStorage from '@react-native-async-storage/async-storage';
import { TreeNode, LLMConfig } from './types';

const TREE_KEY = 'booklogic_tree';
const CONFIG_KEY = 'booklogic_api';
const COLLAPSED_KEY = 'booklogic_collapsed';

export async function loadNodes(): Promise<TreeNode[]> {
  const raw = await AsyncStorage.getItem(TREE_KEY);
  return raw ? JSON.parse(raw) : [];
}

export async function saveNodes(nodes: TreeNode[]): Promise<void> {
  await AsyncStorage.setItem(TREE_KEY, JSON.stringify(nodes));
}

export async function loadConfig(): Promise<LLMConfig> {
  const raw = await AsyncStorage.getItem(CONFIG_KEY);
  return raw ? JSON.parse(raw) : { url: '', key: '', model: '' };
}

export async function saveConfig(cfg: LLMConfig): Promise<void> {
  await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
}

export async function loadCollapsed(): Promise<Set<string>> {
  const raw = await AsyncStorage.getItem(COLLAPSED_KEY);
  return new Set(raw ? JSON.parse(raw) : []);
}

export async function saveCollapsed(ids: Set<string>): Promise<void> {
  await AsyncStorage.setItem(COLLAPSED_KEY, JSON.stringify([...ids]));
}
