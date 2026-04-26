import './globals.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getEnvSummary } from '@/lib/config';

export const metadata: Metadata = {
  title: 'Discharge Agent',
  description: 'AI Discharge Summary & Referral Automation — drafts; clinician signs.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const env = getEnvSummary();
  return (
    <html lang="en">
      <body className="min-h-screen">
        <header className="border-b border-ink-100 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
            <Link href="/" className="flex items-center gap-2">
              <span className="inline-block h-6 w-6 rounded bg-clinical-500" aria-hidden />
              <span className="font-semibold tracking-tight">Discharge Agent</span>
              <span className="pill ml-2">demo</span>
            </Link>
            <div className="flex items-center gap-2 text-xs text-ink-800/70">
              <span className="pill">FHIR: {env.fhirHost}</span>
              <span className="pill">LLM: {env.llmProvider}</span>
              {!env.writebackEnabled && <span className="pill">writeback: off</span>}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-6 py-6">{children}</main>
        <footer className="mx-auto max-w-6xl px-6 py-8 text-xs text-ink-800/60">
          Synthetic data only. Drafts must be reviewed and signed by a licensed clinician.
        </footer>
      </body>
    </html>
  );
}
