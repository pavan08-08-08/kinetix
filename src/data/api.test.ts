import type { Finding } from '../contracts';
import { createClient } from './api';

function check(name: string, ok: boolean): void {
  if (!ok) throw new Error(`FAIL ${name}`);
  console.log(`ok  ${name}`);
}

const original: Finding = {
  id: 'f1', moduleId: 'gymguard', checkId: 'squat_depth', rep: 1, t: 2,
  severity: 'warning', joints: [25], title: 'Depth', what: 'what', why: 'why', fix: 'fix',
};

export async function runApiTests(): Promise<void> {
  const realFetch = globalThis.fetch;
  let calls = 0;
  const fake = (impl: (signal?: AbortSignal | null) => Promise<Response>) => {
    globalThis.fetch = ((_url: unknown, init?: RequestInit) => {
      calls += 1;
      return impl(init?.signal);
    }) as typeof fetch;
  };

  try {
    fake(async () => new Response('{}'));
    check('no URL: originals', (await createClient('').rewordFindings([original]))[0] === original);
    await createClient(undefined).speak('hello');
    check('no URL: no network calls', calls === 0);

    const client = createClient('https://example.invalid/');

    fake(async () => { throw new TypeError('down'); });
    check('server down: originals', (await client.rewordFindings([original]))[0] === original);
    await client.speak('hello');
    check('server down: speak does not throw', true);

    fake(async () => new Response('nope', { status: 503 }));
    check('server error: originals', (await client.rewordFindings([original]))[0] === original);

    fake(async () => new Response(JSON.stringify({ findings: [
      { id: 'f1', what: 'new what', why: 'new why', fix: 'new fix', severity: 'high' },
      { id: 'invented', what: 'x', why: 'x', fix: 'x' },
    ] })));
    const out = await client.rewordFindings([original]);
    check('wording applied', out[0].what === 'new what' && out[0].fix === 'new fix');
    check('nothing added, severity kept', out.length === 1 && out[0].severity === 'warning');

    fake((signal) => new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const keepAlive = setTimeout(() => {}, 8000);
    const start = Date.now();
    const slow = await client.rewordFindings([original]);
    clearTimeout(keepAlive);
    const ms = Date.now() - start;
    check(`timeout after ${ms} ms`, slow[0] === original && ms >= 3800 && ms < 6000);

    console.log('All API tests passed');
  } finally {
    globalThis.fetch = realFetch;
  }
}
