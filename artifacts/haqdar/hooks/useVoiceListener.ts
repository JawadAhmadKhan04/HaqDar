import { useEffect, useRef, useCallback } from "react";
import { Platform } from "react-native";
import {
  useAudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setIsAudioActiveAsync,
} from "expo-audio";
import { transcribeAudio } from "@/utils/stt";

const CHUNK_MS = 4000;

function containsKeyword(transcript: string, keyword: string): boolean {
  return transcript.toLowerCase().includes(keyword.toLowerCase().trim());
}

export function useVoiceListener({
  keyword,
  onTriggered,
  enabled,
}: {
  keyword: string | null;
  onTriggered: () => void;
  enabled: boolean;
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const activeRef = useRef(false);
  const onTriggeredRef = useRef(onTriggered);
  const keywordRef = useRef(keyword);

  useEffect(() => {
    onTriggeredRef.current = onTriggered;
  }, [onTriggered]);

  useEffect(() => {
    keywordRef.current = keyword;
  }, [keyword]);

  const runLoop = useCallback(async () => {
    while (activeRef.current && keywordRef.current) {
      try {
        await recorder.prepareToRecordAsync();
        recorder.record();
        await new Promise<void>((res) => setTimeout(res, CHUNK_MS));
        if (!activeRef.current) {
          await recorder.stop().catch(() => {});
          break;
        }
        await recorder.stop();
        const uri = recorder.uri;
        if (uri && keywordRef.current && activeRef.current) {
          // Use detect_language=true so any spoken language matches typed/recorded keywords
          const transcript = await transcribeAudio(uri, { detectLanguage: true }).catch(() => "");
          if (transcript && containsKeyword(transcript, keywordRef.current)) {
            onTriggeredRef.current();
            // Brief pause after trigger to avoid re-firing immediately
            await new Promise<void>((res) => setTimeout(res, 3000));
          }
        }
      } catch {
        // Brief pause on error before retrying
        await new Promise<void>((res) => setTimeout(res, 1000));
      }
    }
  }, [recorder]);

  useEffect(() => {
    if (!enabled || !keyword) {
      activeRef.current = false;
      return;
    }

    let cancelled = false;

    (async () => {
      // requestRecordingPermissionsAsync can throw on some platforms/versions
      try {
        const result = await requestRecordingPermissionsAsync();
        if (result && result.granted === false) return;
      } catch {
        // permissions API unavailable — proceed and let the recorder handle denial
      }
      if (cancelled) return;

      if (Platform.OS !== "web") {
        try { await setIsAudioActiveAsync(true); } catch {}
      }

      if (cancelled) return;
      activeRef.current = true;
      runLoop().catch(() => {});
    })();

    return () => {
      cancelled = true;
      activeRef.current = false;
    };
  }, [enabled, keyword, runLoop]);

  return { isListening: enabled && !!keyword };
}
