import { createClient, SupabaseClient } from '@supabase/supabase-js';

export type BrowserConfig = { url: string; anonKey: string } | { provider: 'postgres' };

declare global {
  interface Window {
    __WORKFLOW_BACKEND_CONFIG__?: BrowserConfig;
  }
}

const SUPABASE_CONFIG_READY_EVENT = 'supabase-config-ready';

let browserClient: SupabaseClient | null = null;

function waitForConfig(maxWait = 5000): Promise<boolean> {
  if (window.__WORKFLOW_BACKEND_CONFIG__) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    let resolved = false;

    const handler = () => {
      if (!resolved) {
        resolved = true;
        window.removeEventListener(SUPABASE_CONFIG_READY_EVENT, handler);
        resolve(true);
      }
    };

    window.addEventListener(SUPABASE_CONFIG_READY_EVENT, handler);

    setTimeout(() => {
      if (!resolved) {
        resolved = true;
        window.removeEventListener(SUPABASE_CONFIG_READY_EVENT, handler);
        resolve(window.__WORKFLOW_BACKEND_CONFIG__ ? true : false);
      }
    }, maxWait);
  });
}

function isConfigReady(): boolean {
  return !!(window.__WORKFLOW_BACKEND_CONFIG__);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function postgresBrowserClient() {
  async function request(method: string, body?: { email: string; password: string }) {
    try {
      const response = await fetch('/api/auth/session', {
        method,
        cache: 'no-store',
        ...(body && { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
      });
      const { session, error } = await response.json();
      return { data: { session: session ?? null, user: session?.user ?? null }, error: response.ok ? null : { message: error ?? '认证服务暂不可用，请稍后重试' } };
    } catch {
      return { data: { session: null, user: null }, error: { message: '认证服务暂不可用，请稍后重试' } };
    }
  }
  return {
    auth: {
      getSession: () => request('GET'),
      signInWithPassword: (body: { email: string; password: string }) => request('POST', body),
      signOut: () => request('DELETE'),
      signUp: async () => ({ data: { session: null, user: null }, error: { message: '请联系管理员创建账号' } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  };
}

function getSupabaseBrowserClient(): SupabaseClient {
  if (browserClient === null) {
    const config = window.__WORKFLOW_BACKEND_CONFIG__;

    if (config && 'provider' in config) {
      browserClient = postgresBrowserClient() as unknown as SupabaseClient;
      return browserClient;
    }

    if (!config || !config.url || !config.anonKey) {
      throw new Error(
        'Supabase config not found. Make sure SupabaseConfigProvider is included in your layout.tsx and use useSupabaseConfig() to wait for config to be ready.'
      );
    }

    browserClient = createClient(config.url, config.anonKey, {
      db: {
        timeout: 60000,
      },
      auth: {
        autoRefreshToken: true,
        persistSession: true,
      },
    });
  }

  return browserClient;
}

async function getSupabaseBrowserClientWithRetry(maxRetries = 5, retryInterval = 1000): Promise<SupabaseClient> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return getSupabaseBrowserClient();
    } catch {
      if (i < maxRetries - 1) {
        await sleep(retryInterval);
      }
    }
  }
  return getSupabaseBrowserClient();
}

async function getSupabaseBrowserClientAsync(): Promise<SupabaseClient> {
  if (browserClient !== null) {
    return browserClient;
  }

  const ready = await waitForConfig();
  if (!ready) {
    throw new Error(
      'Supabase config not found after waiting. Make sure SupabaseConfigProvider is included in your layout.tsx'
    );
  }

  return getSupabaseBrowserClient();
}

export { getSupabaseBrowserClient, getSupabaseBrowserClientWithRetry, getSupabaseBrowserClientAsync, waitForConfig, isConfigReady };
