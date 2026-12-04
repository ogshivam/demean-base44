import { useCallback, useEffect, useRef, useState } from "react";
import { SPEECH_LANGUAGE, mergeTranscript, readResults, speechError } from "@/lib/speech";

function recognitionConstructor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/**
 * Browser speech-to-text for the patient's own question.
 *
 * It never starts on its own: only `start()` opens the microphone, and `stop()`,
 * `cancel()` or leaving the screen always closes it again. The transcript is
 * handed back once, through `onTranscript`, for the person to check and edit —
 * nothing is submitted from here and no audio is kept.
 */
export function useSpeechRecognition({ onTranscript, language = SPEECH_LANGUAGE } = {}) {
  const [supported, setSupported] = useState(null);
  const [listening, setListening] = useState(false);
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState(null);

  const recognitionRef = useRef(null);
  const finalRef = useRef("");
  const interimRef = useRef("");
  const cancelledRef = useRef(false);
  const failedRef = useRef(false);
  const heardRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  const languageRef = useRef(language);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  // Detection waits until after mount, so the server-rendered markup and the
  // first client render agree and nothing pops in before we know.
  useEffect(() => {
    setSupported(Boolean(recognitionConstructor()));
  }, []);

  const reset = useCallback(() => {
    finalRef.current = "";
    interimRef.current = "";
    heardRef.current = false;
    failedRef.current = false;
    setFinalText("");
    setInterimText("");
  }, []);

  const release = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (!recognition) return;
    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try {
      recognition.abort();
    } catch {
      // Already finished on its own.
    }
  }, []);

  const start = useCallback(() => {
    if (recognitionRef.current) return;
    const Recognition = recognitionConstructor();
    if (!Recognition) {
      setSupported(false);
      setError(speechError("unsupported"));
      return;
    }

    cancelledRef.current = false;
    reset();
    setError(null);

    const recognition = new Recognition();
    recognition.lang = languageRef.current;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);

    recognition.onresult = (event) => {
      const { finalText: heard, interimText: partial } = readResults(event);
      if (heard) {
        heardRef.current = true;
        finalRef.current = mergeTranscript(finalRef.current, heard);
        setFinalText(finalRef.current);
      }
      if (partial) heardRef.current = true;
      interimRef.current = partial;
      setInterimText(partial.trim());
    };

    recognition.onerror = (event) => {
      const code = event?.error || "unknown";
      // Stopping it ourselves is not something the person needs to be told.
      if (code === "aborted") return;
      failedRef.current = true;
      recognitionRef.current = null;
      setListening(false);
      interimRef.current = "";
      setInterimText("");
      setError(speechError(code));
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
      setInterimText("");
      if (failedRef.current) {
        failedRef.current = false;
        return;
      }
      if (cancelledRef.current) return;

      // Words already heard are kept even if the service settled nothing.
      const text = finalRef.current.trim() || interimRef.current.trim();
      interimRef.current = "";
      if (text) {
        onTranscriptRef.current?.(text);
        return;
      }
      if (!heardRef.current) setError(speechError("no-speech"));
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setError(speechError("unknown"));
    }
  }, [reset]);

  const stop = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    try {
      recognition.stop();
    } catch {
      release();
      setListening(false);
    }
  }, [release]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    release();
    setListening(false);
    reset();
    setError(null);
  }, [release, reset]);

  // Leaving the screen — or the page going away — always closes the microphone.
  useEffect(() => {
    return () => {
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (!recognition) return;
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.abort();
      } catch {
        // Nothing left to stop.
      }
    };
  }, []);

  return { supported, listening, finalText, interimText, error, start, stop, cancel };
}