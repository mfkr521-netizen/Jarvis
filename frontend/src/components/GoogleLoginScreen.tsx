import { LogIn } from 'lucide-react';

interface GoogleLoginScreenProps {
  message?: string;
  showLogin?: boolean;
  onRetry?: () => void;
}

export function GoogleLoginScreen({
  message,
  showLogin = false,
  onRetry,
}: GoogleLoginScreenProps) {
  return (
    <main
      className="fixed inset-0 flex items-center justify-center px-6"
      style={{ background: 'var(--color-bg)', color: 'var(--color-text)' }}
    >
      <section
        className="w-full max-w-sm rounded-2xl p-8 text-center"
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
        }}
      >
        <div
          className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{ background: 'var(--color-accent)', color: 'white' }}
        >
          <span className="text-xl font-bold">J</span>
        </div>
        <h1 className="text-2xl font-semibold">Sign in to Jarvis</h1>
        <p
          className="mt-2 text-sm"
          style={{ color: 'var(--color-text-secondary)' }}
        >
          Use your Google account to continue.
        </p>
        {message && (
          <p
            className="mt-4 text-sm"
            style={{ color: 'var(--color-text-secondary)' }}
            role="status"
          >
            {message}
          </p>
        )}
        {showLogin ? (
          <button
            type="button"
            onClick={() => window.location.assign('/api/auth/google/start')}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium"
            style={{ background: 'var(--color-accent)', color: 'white' }}
          >
            <LogIn size={17} />
            Continue with Google
          </button>
        ) : onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-6 rounded-xl px-4 py-3 text-sm font-medium"
            style={{ background: 'var(--color-bg-tertiary)', color: 'var(--color-text)' }}
          >
            Retry
          </button>
        ) : null}
      </section>
    </main>
  );
}
