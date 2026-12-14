import type { Finding, SessionResult } from '../contracts';

const TIMEOUT_MS = 4000;
const MAX_FINDINGS = 20;
const MAX_SPEECH_CHARS = 500;

type Wording = Pick<Finding, 'id' | 'what' | 'why' | 'fix'>;

/** Optional backend. Every method fails quietly, so the app works the same without it. */
export function createClient(rawUrl: string | undefined) {
  const base = (rawUrl ?? '').trim().replace(/\/+$/, '');
  let audio: HTMLAudioElement | null = null;

  async function post<T>(path: string, body: unknown, read: (r: Response) => Promise<T>): Promise<T | null> {
    if (!base || (typeof navigator !== 'undefined' && navigator.onLine === false)) return null;
    try {
      const response = await fetch(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return response.ok ? await read(response) : null;
    } catch {
      return null;
    }
  }

  return {
    async uploadSession(result: SessionResult): Promise<void> {
      await post('/sessions', result, async () => true);
    },

    /** Only what/why/fix can change. Count, order, severity and everything else stay as they were. */
    async rewordFindings(findings: Finding[]): Promise<Finding[]> {
      if (findings.length === 0) return findings;
      const wording: Wording[] = findings
        .slice(0, MAX_FINDINGS)
        .map(({ id, what, why, fix }) => ({ id, what, why, fix }));
      const reply = await post('/reword', { findings: wording }, (r) => r.json() as Promise<{ findings?: Wording[] }>);
      if (!Array.isArray(reply?.findings)) return findings;

      const byId = new Map(reply.findings.map((w) => [w?.id, w]));
      return findings.map((finding) => {
        const w = byId.get(finding.id);
        const usable = w && [w.what, w.why, w.fix].every((v) => typeof v === 'string' && v.trim() !== '');
        return usable ? { ...finding, what: w.what, why: w.why, fix: w.fix } : finding;
      });
    },

    async speak(text: string): Promise<void> {
      const clipped = text.trim().slice(0, MAX_SPEECH_CHARS);
      if (!clipped) return;
      const blob = await post('/speak', { text: clipped }, (r) => r.blob());
      if (!blob) return;
      try {
        audio?.pause();
        const url = URL.createObjectURL(blob);
        audio = new Audio(url);
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play();
      } catch {
        // Playback blocked or unsupported: stay silent.
      }
    },
  };
}
