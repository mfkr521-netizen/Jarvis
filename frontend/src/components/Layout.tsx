import { useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { LogIn } from 'lucide-react';
import { ApprovalBell } from './ApprovalBell';
import { Sidebar } from './Sidebar/Sidebar';
import { SystemPulse } from './SystemPulse';
import { useAppStore } from '../lib/store';
import { checkApiAuthorization, checkHealth, isTauri } from '../lib/api';

export function Layout() {
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const systemPanelOpen = useAppStore((s) => s.systemPanelOpen);
  const apiUrl = useAppStore((s) => s.settings.apiUrl);
  const apiKey = useAppStore((s) => s.settings.apiKey);
  const [apiReachable, setApiReachable] = useState<boolean | null>(null);
  const [apiAuthStatus, setApiAuthStatus] = useState<
    'ok' | 'missing' | 'invalid' | 'unavailable'
  >('unavailable');
  const [googleAuthEnabled, setGoogleAuthEnabled] = useState(false);
  const [googleAuthenticated, setGoogleAuthenticated] = useState(false);

  useEffect(() => {
    if (isTauri()) return;
    fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((session: { enabled?: boolean; authenticated?: boolean } | null) => {
        setGoogleAuthEnabled(Boolean(session?.enabled));
        setGoogleAuthenticated(Boolean(session?.authenticated));
      })
      .catch(() => {
        setGoogleAuthEnabled(false);
        setGoogleAuthenticated(false);
      });
  }, []);

  useEffect(() => {
    const check = () => checkHealth().then(setApiReachable);
    checkApiAuthorization().then(setApiAuthStatus);
    check();
    const interval = setInterval(check, 30000);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [apiUrl, apiKey]);

  const navigate = useNavigate();
  const isJarvizAndroid = typeof window !== 'undefined' && window.location.hostname === 'appassets.androidplatform.net';

  return (
    <div className="flex flex-col h-full w-full overflow-hidden relative" style={{ paddingTop: '3px' }}>
      <div className="hud-backdrop" aria-hidden="true" />
      <SystemPulse apiReachable={apiReachable} />
      <ApprovalBell />

      {/* Health check banner */}
      {apiReachable === false && (
        <div
          className="flex items-center gap-3 px-4 py-2 text-sm shrink-0"
          style={{
            background: 'color-mix(in srgb, var(--color-error) 8%, transparent)',
            borderBottom: '1px solid color-mix(in srgb, var(--color-error) 15%, transparent)',
            color: 'var(--color-text)',
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ background: 'var(--color-error)' }}
          />
          <span>{isJarvizAndroid ? 'Cannot reach Jarvis server' : 'Cannot reach Jarvis backend'}</span>
          <button
            onClick={() => navigate('/settings')}
            className="text-sm underline cursor-pointer ml-auto shrink-0"
            style={{ color: 'var(--color-accent)' }}
          >
            Change URL
          </button>
        </div>
      )}
      {(apiAuthStatus === 'missing' || apiAuthStatus === 'invalid') && (
        <div
          role="alert"
          className="flex items-center gap-3 px-4 py-2 text-sm shrink-0"
          style={{
            background: 'color-mix(in srgb, var(--color-error) 8%, transparent)',
            borderBottom: '1px solid color-mix(in srgb, var(--color-error) 15%, transparent)',
            color: 'var(--color-text)',
          }}
        >
          <span>
            {apiAuthStatus === 'missing'
              ? 'This server requires an API key. Enter OPENJARVIS_API_KEY from the Render service Environment settings.'
              : 'The API key is incorrect. Check OPENJARVIS_API_KEY in the Render service Environment settings.'}
          </span>
          <button
            onClick={() => navigate('/settings')}
            className="text-sm underline cursor-pointer ml-auto shrink-0"
            style={{ color: 'var(--color-accent)' }}
          >
            Open Settings
          </button>
        </div>
      )}

      {googleAuthEnabled && !googleAuthenticated && (
        <button
          type="button"
          onClick={() => window.location.assign('/api/auth/google/start')}
          className="fixed top-4 z-[60] flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium cursor-pointer shadow-md transition-[right] duration-200"
          style={{
            right: systemPanelOpen ? 296 : 16,
            background: 'var(--color-bg-secondary)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-text)',
          }}
        >
          <LogIn size={15} />
          Sign in
        </button>
      )}

      <div className="flex flex-1 min-h-0 relative z-10">
        <Sidebar />
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-20 bg-black/40 md:hidden"
            onClick={() => useAppStore.getState().setSidebarOpen(false)}
          />
        )}
        <main className="flex-1 flex flex-col min-w-0 h-full relative overflow-hidden" style={{ background: 'transparent' }}>
          <div className="flex-1 flex flex-col min-w-0 min-h-0 relative z-[2]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
