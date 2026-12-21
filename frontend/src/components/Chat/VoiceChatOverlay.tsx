import { AudioLines, Square } from 'lucide-react';

export type VoiceChatPhase = 'listening' | 'thinking' | 'speaking';

interface VoiceChatOverlayProps {
  phase: VoiceChatPhase;
  transcript: string;
  supportsLiveTranscription: boolean;
  onSendRecording: () => void;
  onEnd: () => void;
}

export function VoiceChatOverlay({
  phase,
  transcript,
  supportsLiveTranscription,
  onSendRecording,
  onEnd,
}: VoiceChatOverlayProps) {
  const status = {
    listening: 'Listening',
    thinking: 'Thinking',
    speaking: 'Jarvis is speaking',
  }[phase];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Jarvis voice chat"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.58)', backdropFilter: 'blur(10px)' }}
    >
      <div
        className="flex w-full max-w-sm flex-col items-center rounded-3xl px-7 py-9 text-center"
        style={{
          background: 'var(--color-bg-secondary)',
          border: '1px solid var(--color-border)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.35)',
        }}
      >
        <div className="relative mb-7 flex h-36 w-36 items-center justify-center">
          <div
            className="absolute inset-0 rounded-full animate-pulse"
            style={{
              background: 'radial-gradient(circle, var(--color-accent) 0%, transparent 72%)',
              opacity: phase === 'listening' ? 0.35 : 0.55,
              filter: 'blur(8px)',
            }}
          />
          <div
            className="relative flex h-28 w-28 items-center justify-center rounded-full"
            style={{
              background: 'radial-gradient(circle at 35% 30%, #9a8cff, var(--color-accent) 55%, #202052)',
              border: '1px solid rgba(255,255,255,0.35)',
              boxShadow: '0 0 42px color-mix(in srgb, var(--color-accent) 65%, transparent)',
              color: 'white',
            }}
          >
            <AudioLines size={34} strokeWidth={1.7} />
          </div>
        </div>

        <p role="status" className="mb-2 text-base font-semibold" style={{ color: 'var(--color-text)' }}>
          {status}
        </p>
        <p
          aria-live="polite"
          className="mb-7 min-h-12 max-h-32 w-full overflow-y-auto text-sm leading-relaxed"
          style={{ color: 'var(--color-text-secondary)' }}
        >
          {transcript || (supportsLiveTranscription ? 'Speak naturally; pause when you are done.' : 'Tap “Send voice message” when you finish speaking.')}
        </p>

        <div className="flex items-center gap-3">
          {!supportsLiveTranscription && phase === 'listening' && (
            <button
              type="button"
              onClick={onSendRecording}
              className="rounded-full px-4 py-2 text-sm font-medium cursor-pointer"
              style={{ background: 'var(--color-accent)', color: 'white' }}
            >
              Send voice message
            </button>
          )}
          <button
            type="button"
            onClick={onEnd}
            className="flex items-center gap-2 rounded-full px-4 py-2 text-sm cursor-pointer"
            style={{
              background: 'var(--color-bg-tertiary)',
              color: 'var(--color-text-secondary)',
              border: '1px solid var(--color-border)',
            }}
          >
            <Square size={14} />
            End voice chat
          </button>
        </div>
      </div>
    </div>
  );
}
