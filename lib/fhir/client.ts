import { getConfig } from '@/lib/config';
import type { Bundle, FhirResource } from './types';

export interface FhirClientOptions {
  baseUrl?: string;
  bearerToken?: string | null;
}

export class FhirError extends Error {
  status: number;
  body?: unknown;
  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

// Thin FHIR R4 client. No server SDK — the spec is REST + JSON, and the
// hot paths (search, $everything, create) are short.
export class FhirClient {
  private baseUrl: string;
  private bearer: string | null;

  constructor(opts: FhirClientOptions = {}) {
    const cfg = getConfig();
    this.baseUrl = (opts.baseUrl ?? cfg.fhirBaseUrl).replace(/\/+$/, '');
    this.bearer = opts.bearerToken ?? cfg.fhirBearerToken;
  }

  private headers(extra?: Record<string, string>): HeadersInit {
    const h: Record<string, string> = {
      Accept: 'application/fhir+json',
      ...(extra ?? {}),
    };
    if (this.bearer) h.Authorization = `Bearer ${this.bearer}`;
    return h;
  }

  async read<T = FhirResource>(type: string, id: string): Promise<T> {
    const url = `${this.baseUrl}/${type}/${encodeURIComponent(id)}`;
    return this.fetchJson<T>(url);
  }

  async search<T = FhirResource>(
    type: string,
    params: Record<string, string | number | undefined>,
  ): Promise<Bundle<T>> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    const url = `${this.baseUrl}/${type}?${qs.toString()}`;
    return this.fetchJson<Bundle<T>>(url);
  }

  // The standard FHIR way to fetch all resources tied to an encounter.
  // Some servers don't implement this — callers should fall back to
  // per-type searches if it 404s.
  async encounterEverything(id: string, count = 200): Promise<Bundle> {
    const url = `${this.baseUrl}/Encounter/${encodeURIComponent(id)}/$everything?_count=${count}`;
    return this.fetchJson<Bundle>(url);
  }

  async create<T extends FhirResource>(resource: T): Promise<T> {
    const url = `${this.baseUrl}/${resource.resourceType}`;
    return this.fetchJson<T>(url, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/fhir+json' }),
      body: JSON.stringify(resource),
    });
  }

  private async fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, { ...init, headers: init?.headers ?? this.headers() });
    if (!res.ok) {
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        try {
          body = await res.text();
        } catch {
          /* ignore */
        }
      }
      throw new FhirError(`FHIR ${res.status} ${res.statusText} for ${url}`, res.status, body);
    }
    return (await res.json()) as T;
  }
}
