// Centralized config. Reads env once, exposes typed accessors.
// Defaults are chosen so the app boots with zero config (Mock LLM + offline bundle).

export type LlmProviderName = 'mock' | 'groq';

export interface AppConfig {
  fhirBaseUrl: string;
  fhirBearerToken: string | null;
  llmProvider: LlmProviderName;
  groqApiKey: string | null;
  groqModel: string;
  auditLogPath: string;
  writebackEnabled: boolean;
}

let cached: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cached) return cached;
  const groqKey = process.env.GROQ_API_KEY?.trim() || null;
  const requestedProvider = (process.env.LLM_PROVIDER || '').toLowerCase();
  const provider: LlmProviderName =
    requestedProvider === 'groq' && groqKey
      ? 'groq'
      : requestedProvider === 'mock'
        ? 'mock'
        : groqKey
          ? 'groq'
          : 'mock';

  cached = {
    fhirBaseUrl: process.env.FHIR_BASE_URL?.trim() || 'https://hapi.fhir.org/baseR4',
    fhirBearerToken: process.env.FHIR_BEARER_TOKEN?.trim() || null,
    llmProvider: provider,
    groqApiKey: groqKey,
    groqModel: process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile',
    auditLogPath: process.env.AUDIT_LOG_PATH?.trim() || './data/audit.log.jsonl',
    writebackEnabled: (process.env.ENABLE_FHIR_WRITEBACK || '').toLowerCase() === 'true',
  };
  return cached;
}

export function getEnvSummary() {
  const cfg = getConfig();
  let host = 'unknown';
  try {
    host = new URL(cfg.fhirBaseUrl).host;
  } catch {
    /* ignore */
  }
  return {
    fhirHost: host,
    llmProvider: cfg.llmProvider,
    writebackEnabled: cfg.writebackEnabled,
  };
}
