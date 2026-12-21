"""Google Gemini speech-to-text and text-to-speech backends."""

from __future__ import annotations

import base64
import io
import os
import re
import wave
from typing import List, Optional

from openjarvis.core.registry import SpeechRegistry, TTSRegistry
from openjarvis.speech._stubs import SpeechBackend, TranscriptionResult
from openjarvis.speech.tts import TTSBackend, TTSResult

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None
    types = None


_STT_MODEL = "gemini-3.5-flash-lite"
_TTS_MODEL = "gemini-2.5-flash-preview-tts"
_DEFAULT_VOICE = "Charon"
_AUDIO_MIME_TYPES = {
    "aac": "audio/aac",
    "aiff": "audio/aiff",
    "flac": "audio/flac",
    "m4a": "audio/mp4",
    "mp3": "audio/mpeg",
    "ogg": "audio/ogg",
    "wav": "audio/wav",
    "webm": "audio/webm",
}


def _client_for(api_key: str):
    if not api_key:
        return None
    if genai is None:
        raise RuntimeError(
            "Gemini speech requires the optional google-genai dependency"
        )
    return genai.Client(api_key=api_key)


def _pcm_to_wav(pcm: bytes, sample_rate: int) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        wav_file.writeframes(pcm)
    return output.getvalue()


@SpeechRegistry.register("google")
class GeminiSpeechBackend(SpeechBackend):
    """Speech-to-text through the configured Google Gemini API key."""

    backend_id = "google"

    def __init__(self, api_key: Optional[str] = None) -> None:
        self._api_key = (
            api_key
            or os.environ.get("GEMINI_API_KEY", "")
            or os.environ.get("GOOGLE_API_KEY", "")
        )
        self._client = _client_for(self._api_key)

    def transcribe(
        self,
        audio: bytes,
        *,
        format: str = "wav",
        language: Optional[str] = None,
        hotwords: Optional[str] = None,
    ) -> TranscriptionResult:
        if self._client is None or types is None:
            raise RuntimeError("Gemini speech client is not initialized")
        mime_type = _AUDIO_MIME_TYPES.get(format.lower())
        if mime_type is None:
            raise ValueError(f"Unsupported audio format: {format}")

        instructions = "Transcribe the audio exactly. Return only the spoken words."
        if language:
            instructions += f" The spoken language is {language}."
        if hotwords:
            instructions += f" Names or terms may include: {hotwords}."

        response = self._client.models.generate_content(
            model=_STT_MODEL,
            contents=[
                types.Part.from_bytes(data=audio, mime_type=mime_type),
                instructions,
            ],
        )
        return TranscriptionResult(text=(response.text or "").strip())

    def health(self) -> bool:
        return self._client is not None and bool(self._api_key)

    def supported_formats(self) -> List[str]:
        return list(_AUDIO_MIME_TYPES)


@TTSRegistry.register("google_tts")
class GeminiTTSBackend(TTSBackend):
    """Text-to-speech through Gemini's native audio generation model."""

    backend_id = "google_tts"

    def __init__(self, api_key: Optional[str] = None) -> None:
        self._api_key = (
            api_key
            or os.environ.get("GEMINI_API_KEY", "")
            or os.environ.get("GOOGLE_API_KEY", "")
        )
        self._client = _client_for(self._api_key)

    def synthesize(
        self,
        text: str,
        *,
        voice_id: str = "",
        speed: float = 1.0,
        output_format: str = "wav",
    ) -> TTSResult:
        if self._client is None or types is None:
            raise RuntimeError("Gemini speech client is not initialized")
        if output_format != "wav":
            raise ValueError("Gemini TTS currently supports WAV output only")

        voice = voice_id or _DEFAULT_VOICE
        prompt = text
        if speed != 1.0:
            prompt = f"Speak at a rate of {speed:.2f}x. {text}"

        response = self._client.models.generate_content(
            model=_TTS_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_modalities=["AUDIO"],
                speech_config=types.SpeechConfig(
                    voice_config=types.VoiceConfig(
                        prebuilt_voice_config=types.PrebuiltVoiceConfig(
                            voice_name=voice
                        )
                    )
                ),
            ),
        )
        candidates = getattr(response, "candidates", None) or []
        if not candidates:
            raise RuntimeError("Gemini TTS returned no candidates")
        parts = getattr(candidates[0].content, "parts", None) or []
        inline_data = next(
            (part.inline_data for part in parts if getattr(part, "inline_data", None)),
            None,
        )
        if inline_data is None or not inline_data.data:
            raise RuntimeError("Gemini TTS returned no audio data")

        audio = inline_data.data
        if isinstance(audio, str):
            audio = base64.b64decode(audio)
        mime_type = getattr(inline_data, "mime_type", "") or ""
        sample_rate_match = re.search(r"rate=(\d+)", mime_type)
        sample_rate = int(sample_rate_match.group(1)) if sample_rate_match else 24000
        if audio.startswith(b"RIFF"):
            wav_audio = audio
        else:
            wav_audio = _pcm_to_wav(audio, sample_rate)

        return TTSResult(
            audio=wav_audio,
            format="wav",
            voice_id=voice,
            sample_rate=sample_rate,
            metadata={"backend": self.backend_id, "model": _TTS_MODEL},
        )

    def available_voices(self) -> List[str]:
        return [
            "Kore",
            "Puck",
            "Charon",
            "Fenrir",
            "Aoede",
            "Leda",
            "Orus",
            "Zephyr",
        ]

    def health(self) -> bool:
        return self._client is not None and bool(self._api_key)
