// Shared types — identical data model to Chrome extension for JSON compatibility

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
}

export interface TreeNode {
  id: string;
  parentId: string | null;
  title: string;
  fullText: string;
  sourceUrl: string;
  timestamp: string;
  lastAccessedAt?: string;
  children: TreeNode[];
  chatHistory: ChatMessage[];
}

export interface LLMConfig {
  url: string;
  key: string;
  model: string;
}
