import { getConfig } from '@/lib/config';
import { GroqProvider } from './groq';
import { MockProvider } from './mock';
import type { LlmProvider } from './provider';

let cached: LlmProvider | null = null;

export function getLlm(): LlmProvider {
  if (cached) return cached;
  const cfg = getConfig();
  cached = cfg.llmProvider === 'groq' ? new GroqProvider() : new MockProvider();
  return cached;
}

export type { LlmProvider } from './provider';
