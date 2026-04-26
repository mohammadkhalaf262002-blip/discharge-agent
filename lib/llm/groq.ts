import Groq from 'groq-sdk';
import type { z } from 'zod';
import { getConfig } from '@/lib/config';
import type {
  CompleteJsonOptions,
  CompleteTextOptions,
  LlmJsonResult,
  LlmProvider,
  LlmTextResult,
} from './provider';

// Groq's OpenAI-compatible endpoint supports `response_format: json_object`
// but not strict per-schema validation, so we always validate the parsed
// JSON with Zod and surface a clean error if the model drifted.
export class GroqProvider implements LlmProvider {
  name = 'groq';
  private client: Groq;
  private model: string;

  constructor() {
    const cfg = getConfig();
    if (!cfg.groqApiKey) {
      throw new Error('GROQ_API_KEY is not set; cannot construct GroqProvider.');
    }
    this.client = new Groq({ apiKey: cfg.groqApiKey });
    this.model = cfg.groqModel;
  }

  async completeJSON<S extends z.ZodTypeAny>(opts: CompleteJsonOptions<S>): Promise<LlmJsonResult<S>> {
    const start = Date.now();
    const messages = withSchemaHint(opts);
    const res = await this.client.chat.completions.create({
      model: this.model,
      temperature: opts.temperature ?? 0.2,
      max_tokens: opts.maxTokens ?? 2048,
      response_format: { type: 'json_object' },
      messages,
    });
    const raw = res.choices[0]?.message?.content ?? '';
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new Error(
        `Groq returned non-JSON for schema "${opts.schemaName}": ${(err as Error).message}\n--- RAW ---\n${raw}`,
      );
    }
    const validated = opts.schema.safeParse(parsed);
    if (!validated.success) {
      throw new Error(
        `Groq output failed schema "${opts.schemaName}": ${validated.error.message}\n--- RAW ---\n${raw}`,
      );
    }
    return {
      data: validated.data,
      raw,
      model: this.model,
      promptTokens: res.usage?.prompt_tokens,
      completionTokens: res.usage?.completion_tokens,
      latencyMs: Date.now() - start,
    };
  }

  async completeText(opts: CompleteTextOptions): Promise<LlmTextResult> {
    const start = Date.now();
    const res = await this.client.chat.completions.create({
      model: this.model,
      temperature: opts.temperature ?? 0.4,
      max_tokens: opts.maxTokens ?? 1500,
      messages: opts.messages,
    });
    const text = res.choices[0]?.message?.content ?? '';
    return {
      text,
      model: this.model,
      promptTokens: res.usage?.prompt_tokens,
      completionTokens: res.usage?.completion_tokens,
      latencyMs: Date.now() - start,
    };
  }
}

function withSchemaHint<S extends z.ZodTypeAny>(opts: CompleteJsonOptions<S>) {
  if (!opts.schemaHint) return opts.messages;
  const sysIdx = opts.messages.findIndex((m) => m.role === 'system');
  const hint = `Respond with a single JSON object matching this shape:\n${opts.schemaHint}\nReturn ONLY the JSON object — no prose, no code fences.`;
  if (sysIdx >= 0) {
    const updated = [...opts.messages];
    updated[sysIdx] = { ...updated[sysIdx], content: `${updated[sysIdx].content}\n\n${hint}` };
    return updated;
  }
  return [{ role: 'system' as const, content: hint }, ...opts.messages];
}
