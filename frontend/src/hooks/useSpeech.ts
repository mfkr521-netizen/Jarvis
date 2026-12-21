import { useState, useCallback, useRef, useEffect } from 'react';
import { transcribeAudio, fetchSpeechHealth } from '../lib/api';

export type SpeechState = 'idle' | 'recording' | 'transcribing';

interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: { readonly transcript: string };
}

interface RecognitionEvent {
  readonly resultIndex: number;
  readonly results: ArrayLike<RecognitionResult>;
}

interface BrowserRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => BrowserRecognition;
type SpeechWindow = Window & {
  SpeechRecognition?: RecognitionConstructor;
  webkitSpeechRecognition?: RecognitionConstructor;
};

function recognitionConstructor(): RecognitionConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  const speechWindow = window as SpeechWindow;
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}

function speechErrorMessage(error: string): string {
  if (error === 'not-allowed' || error === 'service-not-allowed') {
    return 'Microphone or speech recognition access was denied';
  }
  if (error === 'network') return 'Browser speech recognition is unavailable';
  if (error === 'no-speech') return 'No speech detected';
  return 'Speech recognition failed';
}

export function updateRecognitionTranscript(
  event: RecognitionEvent,
  previousFinalTranscript: string,
): { finalTranscript: string; interimTranscript: string; transcript: string } {
  let finalTranscript = previousFinalTranscript;
  let interimTranscript = '';
  for (let i = event.resultIndex; i < event.results.length; i += 1) {
    const result = event.results[i];
    const text = result[0]?.transcript?.trim();
    if (!text) continue;
    if (result.isFinal) {
      finalTranscript = [finalTranscript, text].filter(Boolean).join(' ');
    } else {
      interimTranscript = [interimTranscript, text].filter(Boolean).join(' ');
    }
  }
  return {
    finalTranscript,
    interimTranscript,
    transcript: [finalTranscript, interimTranscript].filter(Boolean).join(' '),
  };
}

export function useSpeech() {
  const [state, setState] = useState<SpeechState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [available, setAvailable] = useState(() => Boolean(recognitionConstructor()));
  const [transcript, setTranscript] = useState('');
  const [supportsLiveTranscription] = useState(() => Boolean(recognitionConstructor()));
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const stopRequestedRef = useRef(false);
  const finalTranscriptRef = useRef('');
  const interimTranscriptRef = useRef('');
  const resolveStopRef = useRef<((text: string) => void) | null>(null);

  useEffect(() => {
    const hasBrowserRecognition = Boolean(recognitionConstructor());
    fetchSpeechHealth()
      .then((health) => setAvailable(hasBrowserRecognition || health.available))
      .catch(() => setAvailable(hasBrowserRecognition));
  }, []);

  const finishRecognition = useCallback((recognition: BrowserRecognition) => {
    if (recognitionRef.current !== recognition) return;
    if (!stopRequestedRef.current) {
      try {
        recognition.start();
        return;
      } catch {
        setError('Speech recognition stopped unexpectedly');
      }
    }

    recognitionRef.current = null;
    stopRequestedRef.current = false;
    const text = [finalTranscriptRef.current, interimTranscriptRef.current]
      .filter(Boolean)
      .join(' ')
      .trim();
    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    setTranscript('');
    setState('idle');
    const resolve = resolveStopRef.current;
    resolveStopRef.current = null;
    resolve?.(text);
  }, []);

  const startRecording = useCallback(async (): Promise<boolean> => {
    setError(null);
    setTranscript('');
    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    stopRequestedRef.current = false;

    const Recognition = recognitionConstructor();
    if (Recognition) {
      try {
        const recognition = new Recognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = navigator.language || 'en-US';
        recognition.onresult = (event) => {
          const result = updateRecognitionTranscript(
            event,
            finalTranscriptRef.current,
          );
          finalTranscriptRef.current = result.finalTranscript;
          interimTranscriptRef.current = result.interimTranscript;
          setTranscript(result.transcript);
        };
        recognition.onerror = (event) => {
          setError(speechErrorMessage(event.error));
          stopRequestedRef.current = true;
          try {
            recognition.stop();
          } catch {}
          finishRecognition(recognition);
        };
        recognition.onend = () => finishRecognition(recognition);
        recognitionRef.current = recognition;
        recognition.start();
        setState('recording');
        return true;
      } catch {
        recognitionRef.current = null;
        setError('Could not start browser speech recognition');
        setState('idle');
        return false;
      }
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone not supported in this browser');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setState('recording');
      return true;
    } catch {
      setError('Microphone access denied');
      setState('idle');
      return false;
    }
  }, [finishRecognition]);

  const stopRecording = useCallback(async (): Promise<string> => {
    const recognition = recognitionRef.current;
    if (recognition) {
      setState('transcribing');
      return new Promise((resolve) => {
        resolveStopRef.current = resolve;
        stopRequestedRef.current = true;
        try {
          recognition.stop();
        } catch {
          finishRecognition(recognition);
        }
      });
    }

    return new Promise((resolve, reject) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state !== 'recording') {
        reject(new Error('Not recording'));
        return;
      }

      recorder.onstop = async () => {
        setState('transcribing');

        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        chunksRef.current = [];

        try {
          const result = await transcribeAudio(blob);
          setState('idle');
          resolve(result.text);
        } catch (err) {
          setState('idle');
          const message = err instanceof Error ? err.message : 'Transcription failed';
          setError(message);
          reject(err);
        }
      };

      recorder.stop();
    });
  }, [finishRecognition]);

  useEffect(() => () => {
    recognitionRef.current?.abort();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  return {
    state,
    error,
    available,
    transcript,
    supportsLiveTranscription,
    startRecording,
    stopRecording,
    isRecording: state === 'recording',
    isTranscribing: state === 'transcribing',
  };
}
