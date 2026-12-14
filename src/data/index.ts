/// <reference types="vite/client" />
import type { Finding, SessionStore } from '../contracts';
import { createClient } from './api';
import { createSessionStore } from './sessionStore';

const client = createClient(import.meta.env.VITE_API_URL as string | undefined);
const local = createSessionStore();

export const sessionStore: SessionStore = {
  ...local,
  async save(result) {
    await local.save(result);
    void client.uploadSession(result); // not awaited: saving never waits for the network
  },
};

export function rewordFindings(f: Finding[]): Promise<Finding[]> {
  return client.rewordFindings(f);
}

export function speak(text: string): Promise<void> {
  return client.speak(text);
}
