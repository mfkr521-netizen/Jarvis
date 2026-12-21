// Must stay the first import: fills in crypto.randomUUID before any module uses it.
import './lib/polyfills';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GoogleLoginScreen } from './components/GoogleLoginScreen';
import { accountStorageKey, setActiveAccount } from './lib/account-storage';
import { initApiBase } from './lib/api';
import { initAnalytics } from './lib/analytics';
import './index.css';

const isJarvizAndroid =
  typeof window !== 'undefined' && window.location.hostname === 'appassets.androidplatform.net';

function applyTheme() {
  try {
    const raw = localStorage.getItem(accountStorageKey('openjarvis-settings'));
    const settings = raw ? JSON.parse(raw) : {};
    const theme = settings.theme || (isJarvizAndroid ? 'dark' : 'system');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else if (theme === 'light') {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    }
  } catch { /* use system default */ }
}

if (isJarvizAndroid) {
  document.title = 'JARVIZ AI';
  document.documentElement.classList.add('jarviz-android');
}

const root = createRoot(document.getElementById('root')!);

function renderLogin(
  message: string,
  showLogin: boolean,
  onRetry?: () => void,
): void {
  root.render(
    <StrictMode>
      <ErrorBoundary>
        <GoogleLoginScreen
          message={message}
          showLogin={showLogin}
          onRetry={onRetry}
        />
      </ErrorBoundary>
    </StrictMode>,
  );
}

async function bootstrap(): Promise<void> {
  await initApiBase();
  if (!isJarvizAndroid && !window.__TAURI_INTERNALS__) {
    try {
      const response = await fetch('/api/auth/session', {
        credentials: 'same-origin',
      });
      if (response.status === 404) {
        setActiveAccount(null);
      } else if (!response.ok) {
        throw new Error(`Authentication check failed (${response.status})`);
      } else if ((response.headers.get('content-type') || '').includes('application/json')) {
        const session = await response.json() as {
          enabled?: boolean;
          authenticated?: boolean;
          subject?: string | null;
        };
        if (session.enabled) {
          if (session.authenticated && session.subject) {
            setActiveAccount(session.subject);
          } else {
            setActiveAccount(null);
            renderLogin('Sign in to access your Jarvis account.', true);
            return;
          }
        } else {
          setActiveAccount(null);
        }
      } else {
        setActiveAccount(null);
      }
    } catch (error) {
      renderLogin(
        error instanceof Error ? error.message : 'Could not verify your session.',
        false,
        () => { void bootstrap(); },
      );
      return;
    }
  } else {
    setActiveAccount(null);
  }

  applyTheme();
  void initAnalytics();
  const { default: App } = await import('./App');
  const Router = isJarvizAndroid ? HashRouter : BrowserRouter;
  root.render(
    <StrictMode>
      <ErrorBoundary>
        <Router>
          <App />
        </Router>
      </ErrorBoundary>
    </StrictMode>,
  );
}

void bootstrap();
