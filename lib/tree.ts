import { TreeNode } from './types';

export function genId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function truncate(text: string, len = 50): string {
  return text.length > len ? text.slice(0, len) + '…' : text;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function findNode(id: string, list: TreeNode[]): TreeNode | null {
  for (const n of list) {
    if (n.id === id) return n;
    const found = findNode(id, n.children);
    if (found) return found;
  }
  return null;
}

export function getAncestors(id: string, nodes: TreeNode[]): TreeNode[] {
  const path: TreeNode[] = [];
  let node = findNode(id, nodes);
  while (node) {
    path.unshift(node);
    node = node.parentId ? findNode(node.parentId, nodes) : null;
  }
  return path;
}

export function addNode(
  nodes: TreeNode[],
  text: string,
  parentId: string | null = null,
  sourceUrl = ''
): { nodes: TreeNode[]; newNode: TreeNode } {
  const newNode: TreeNode = {
    id: genId(),
    parentId,
    title: truncate(text),
    fullText: text,
    sourceUrl,
    timestamp: new Date().toISOString(),
    children: [],
    chatHistory: [],
  };
  if (parentId) {
    const parent = findNode(parentId, nodes);
    if (parent) parent.children.push(newNode);
  } else {
    nodes.unshift(newNode);
  }
  return { nodes: [...nodes], newNode };
}

export function removeNode(id: string, list: TreeNode[]): boolean {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) {
      list.splice(i, 1);
      return true;
    }
    if (removeNode(id, list[i].children)) return true;
  }
  return false;
}

export function collectNodes(node: TreeNode, out: TreeNode[] = []): TreeNode[] {
  out.push(node);
  for (const c of node.children) collectNodes(c, out);
  return out;
}

// Returns sets of { lastReadId, prevReadId } per root
export function getLastReadIds(nodes: TreeNode[]): { lastRead: Set<string>; prevRead: Set<string> } {
  const lastRead = new Set<string>();
  const prevRead = new Set<string>();
  for (const root of nodes) {
    const all = collectNodes(root);
    all.sort((a, b) => (b.lastAccessedAt || b.timestamp || '').localeCompare(a.lastAccessedAt || a.timestamp || ''));
    if (all[0]) lastRead.add(all[0].id);
    if (all[1]) prevRead.add(all[1].id);
  }
  return { lastRead, prevRead };
}

export function buildExportMd(rootNodes: TreeNode[]): string {
  const date = new Date().toISOString().slice(0, 10);
  let md = `# LibreIntel Export — ${date}\n\n`;

  md += '```mermaid\nflowchart TD\n';
  const allNodes: TreeNode[] = [];
  flattenNodes(rootNodes, allNodes);
  allNodes.forEach(n => {
    const label = n.title.replace(/"/g, "'").replace(/[[\](){}]/g, ' ').replace(/\n/g, ' ');
    md += `  ${n.id}["${label}<br/><i>${formatTime(n.timestamp)}</i>"]\n`;
  });
  allNodes.forEach(n => {
    n.children.forEach(c => { md += `  ${n.id} --> ${c.id}\n`; });
  });
  md += '```\n\n---\n\n## Detailed Notes\n\n';
  rootNodes.forEach(n => { md += renderNodeMd(n, 2); });
  return md;
}

function flattenNodes(list: TreeNode[], out: TreeNode[]) {
  list.forEach(n => { out.push(n); flattenNodes(n.children, out); });
}

function renderNodeMd(node: TreeNode, level: number): string {
  const h = '#'.repeat(Math.min(level, 6));
  let md = `${h} ${node.title}\n`;
  md += `> ${node.fullText.replace(/\n/g, '\n> ')}\n`;
  md += `> *${formatTime(node.timestamp)}*`;
  if (node.sourceUrl) md += ` | [Source](${node.sourceUrl})`;
  md += '\n\n';
  node.chatHistory.forEach(m => {
    md += m.role === 'user'
      ? `**Q:** ${m.content} *(${formatTime(m.timestamp)})*\n\n`
      : `**A:** ${m.content}\n\n`;
  });
  node.children.forEach(c => { md += renderNodeMd(c, level + 1); });
  return md;
}
