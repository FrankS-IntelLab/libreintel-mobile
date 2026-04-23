import { LLMConfig, ChatMessage } from './types';

export async function chatWithLLM(
  cfg: LLMConfig,
  systemPrompt: string,
  messages: ChatMessage[]
): Promise<string> {
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.key}`,
    },
    body: JSON.stringify({
      model: cfg.model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages.map(m => ({ role: m.role, content: m.content })),
      ],
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API error ${res.status}: ${err}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '(empty response)';
}

export async function generateTitle(cfg: LLMConfig, text: string): Promise<string | null> {
  if (!cfg.url || !cfg.key) return null;
  try {
    const reply = await chatWithLLM(cfg, 'Generate a concise one-line title (max 8 words) summarizing this text. Return ONLY the title, nothing else.', [
      { role: 'user', content: text, timestamp: '' },
    ]);
    return reply.replace(/^["']|["']$/g, '');
  } catch {
    return null;
  }
}
