import { useState, type FormEvent } from 'react';
import { useAppStore } from '../lib/store';

interface AndroidConnectScreenProps {
  onContinueOffline: () => void;
}

export function AndroidConnectScreen({ onContinueOffline }: AndroidConnectScreenProps) {
  const updateSettings = useAppStore((state) => state.updateSettings);
  const [apiUrl, setApiUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState('');

  const connect = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = apiUrl.trim().replace(/\/+$/, '');
    try {
      const parsed = new URL(normalized);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Unsupported protocol');
      updateSettings({ apiUrl: normalized, apiKey: apiKey.trim(), theme: 'dark' });
      setError('');
    } catch {
      setError('Enter a valid server URL, including http:// or https://');
    }
  };

  return (
    <main className="min-h-full w-full flex items-center justify-center px-5 py-10" style={{ background: '#070b11', color: '#ededef' }}>
      <section className="w-full max-w-md rounded-3xl p-6 sm:p-8" style={{ background: '#101923', border: '1px solid rgba(34,211,238,.22)', boxShadow: '0 0 45px rgba(34,211,238,.08)' }}>
        <div className="text-center mb-7">
          <div className="mx-auto mb-4 grid place-items-center rounded-full w-20 h-20" style={{ border: '1px solid rgba(34,211,238,.55)', boxShadow: 'inset 0 0 24px rgba(34,211,238,.14), 0 0 28px rgba(34,211,238,.12)' }}>
            <span className="text-3xl font-semibold" style={{ color: '#67e8f9' }}>J</span>
          </div>
          <p className="text-xs tracking-[.35em] font-semibold" style={{ color: '#67e8f9' }}>PERSONAL AI SYSTEM</p>
          <h1 className="text-3xl font-semibold tracking-wider mt-2">Jarvis</h1>
          <p className="text-sm mt-3" style={{ color: '#9caab8' }}>Connect to your Jarvis server to start chatting.</p>
        </div>

        <form onSubmit={connect} className="space-y-4">
          <label className="block text-sm">
            <span className="block mb-2" style={{ color: '#c6d2dc' }}>Server API address</span>
            <input
              value={apiUrl}
              onChange={(event) => setApiUrl(event.target.value)}
              placeholder="https://your-server.example"
              autoCapitalize="none"
              autoCorrect="off"
              inputMode="url"
              className="w-full rounded-xl px-4 py-3 outline-none"
              style={{ background: '#09111a', border: '1px solid #263b4b', color: '#f4fbff' }}
            />
          </label>
          <label className="block text-sm">
            <span className="block mb-2" style={{ color: '#c6d2dc' }}>API key <span style={{ color: '#7c8c99' }}>(optional)</span></span>
            <input
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder="Only if your server requires it"
              autoComplete="off"
              className="w-full rounded-xl px-4 py-3 outline-none"
              style={{ background: '#09111a', border: '1px solid #263b4b', color: '#f4fbff' }}
            />
          </label>
          {error && <p role="alert" className="text-sm" style={{ color: '#ff8b8b' }}>{error}</p>}
          <button type="submit" className="w-full rounded-xl py-3 font-semibold" style={{ background: '#22d3ee', color: '#061017' }}>
            CONNECT JARVIZ
          </button>
        </form>

        <p className="text-xs leading-relaxed mt-5" style={{ color: '#81919f' }}>
          The APK is the Android client. The Jarvis AI server must be running on a computer or hosted server reachable from this phone. Use HTTPS for servers exposed to the internet.
        </p>
        <button type="button" onClick={onContinueOffline} className="w-full mt-4 py-2 text-sm" style={{ color: '#8da6b8' }}>
          Continue without connecting
        </button>
      </section>
    </main>
  );
}
