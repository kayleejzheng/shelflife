import type { Session } from '@supabase/supabase-js';
import { createDemoStore } from './store';
import { DEMO_USER } from './fixtures';

let store: ReturnType<typeof createDemoStore> | undefined;
const initial = { active: false, revision: 0 };
let snapshot = initial;
const listeners = new Set<() => void>();
export const getDemoSnapshot = () => snapshot;
export const getServerDemoSnapshot = () => initial;
export const isDemoMode = () => snapshot.active;
export function subscribeDemo(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function notify(active: boolean) { snapshot = { active, revision: snapshot.revision + 1 }; listeners.forEach((listener) => listener()); }
export function startDemo() { store = createDemoStore(); notify(true); }
export function resetDemo() { if (isDemoMode()) { store = createDemoStore(); notify(true); } }
export function exitDemo() { notify(false); }

export const demoSession: Session = {
  access_token: 'local-demo-only', refresh_token: '', token_type: 'bearer', expires_in: 0,
  user: { id: DEMO_USER, email: 'alex.chen@example.com', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '2026-01-01T00:00:00Z' },
};
const unavailable = async () => ({ data: null, error: new Error('Account and photo uploads are unavailable in the local demo.') });
export function getDemoClient() {
  if (!isDemoMode() || !store) throw new Error('Demo mode is not active.');
  return {
    from: store.from,
    rpc: store.rpc,
    auth: {
      getSession: async () => ({ data: { session: demoSession }, error: null }),
      getUser: async () => ({ data: { user: demoSession.user }, error: null }),
      signOut: async () => { exitDemo(); return { error: null }; },
      updateUser: unavailable,
    },
    storage: { from: () => ({ upload: unavailable }) },
    functions: {
      invoke: async (name: string) => {
        if (name !== 'scan-receipt') return { data: null, error: { message: 'This function is unavailable in the demo.' } };
        return { data: { items: [
          { name: 'Strawberries', rawName: 'ORG STRAWBERRIES' },
          { name: 'Avocados', rawName: 'HASS AVOCADOS' },
          { name: 'Feta', rawName: 'CRUMBLED FETA' },
          { name: 'Sourdough bread', rawName: 'SOURDOUGH LOAF' },
        ], skipped: [{ name: 'Paper shopping bag', reason: 'Non-food' }, { name: 'DRIED MNGO', reason: 'Not sure', suggestion: 'Dried mango' }] }, error: null };
      },
    },
  };
}
