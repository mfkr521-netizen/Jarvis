import { describe, expect, it } from 'vitest';
import { updateRecognitionTranscript } from './useSpeech';

function result(text: string, isFinal: boolean) {
  return Object.assign([{ transcript: text }], { isFinal });
}

describe('updateRecognitionTranscript', () => {
  it('combines finalized words with the current interim transcript', () => {
    const updated = updateRecognitionTranscript(
      {
        resultIndex: 1,
        results: [
          result('Already final', true),
          result('hello there', true),
          result('how are', false),
        ],
      },
      'Earlier words',
    );

    expect(updated).toEqual({
      finalTranscript: 'Earlier words hello there',
      interimTranscript: 'how are',
      transcript: 'Earlier words hello there how are',
    });
  });

  it('replaces interim words on the next recognition event', () => {
    const updated = updateRecognitionTranscript(
      {
        resultIndex: 0,
        results: [result('final sentence', true), result('new words', false)],
      },
      'previous',
    );

    expect(updated.transcript).toBe('previous final sentence new words');
  });
});
