// LLM provider abstraction. Anything that swaps providers (Groq → Azure
// OpenAI with BAA, on-prem Llama, etc.) only needs to implement this.
//
// Two entry points:
//   - completeJSON: for structured outputs, the agent's primary mode
//   - completeText: for the free-form patient-friendly letter

import type { z } from 'zod';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// Generic over the schema so `data` is the schema's *output* type
// (defaults applied), not the input type. This is the difference between
// `z.infer<S>` and `z.input<S>`.
export interface CompleteJsonOptions<S extends z.ZodTypeAny> {
  messages: LlmMessage[];
  schema: S;
  schemaName: string;
  schemaDescription?: string;
  temperature?: number;
  maxTokens?: number;
  // Free-form description of the schema, included in the system prompt
  // when the underlying provider doesn't support strict JSON schema mode.
  schemaHint?: string;
}

export interface CompleteTextOptions {
  messages: LlmMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface LlmCompletion {
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  latencyMs: number;
}

export interface LlmJsonResult<S extends z.ZodTypeAny> extends LlmCompletion {
  data: z.infer<S>;
  raw: string;
}

export interface LlmTextResult extends LlmCompletion {
  text: string;
}

export interface LlmProvider {
  name: string;
  completeJSON<S extends z.ZodTypeAny>(opts: CompleteJsonOptions<S>): Promise<LlmJsonResult<S>>;
  completeText(opts: CompleteTextOptions): Promise<LlmTextResult>;
}
