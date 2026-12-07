import { useCallback, useEffect, useRef, useState } from "react";
import { COMPANION_NAME } from "@/lib/companion-persona";
import { useLanguage } from "@/lib/language";
import { endCompanionCall, startCompanionCall } from "@/lib/fns/companion-call";
import { reportVoiceActivity } from "@/lib/idle-session";

/**
 * One spoken conversation, held in one place.
 *
 * Audio goes straight from the microphone to the voice model over WebRTC — the
 * app only exchanges a single offer and answer. Captions are built from the
 * session's own transcript events so a person with hearing loss can follow, and
 * hanging up always closes both the platform session and the session record.
 */
export default function useCompanionCall() {
  const { language } = useLanguage();
  const startCall = startCompanionCall;
  const endCall = endCompanionCall;

  const [status, setStatus] = useState("idle"); // idle | connecting | live | ended | error
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);
  const [captions, setCaptions] = useState({ you: "", ada: "" });

  const audioRef = useRef(null);
  const peerRef = useRef(null);
  const streamRef = useRef(null);
  const channelRef = useRef(null);
  const sessionRef = useRef({ row: null, id: null });
  const startedAtRef = useRef(0);
  const closingRef = useRef(false);

  const teardown = useCallback(async () => {
    if (closingRef.current) return;
    closingRef.current = true;

    const { row, id } = sessionRef.current;
    try {
      channelRef.current?.close();
    } catch {
      /* Already closed. */
    }
    try {
      peerRef.current?.close();
    } catch {
      /* Already closed. */
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    channelRef.current = null;
    peerRef.current = null;
    streamRef.current = null;

    if (row) {
      const duration = startedAtRef.current ? Math.round((Date.now() - startedAtRef.current) / 1000) : undefined;
      await endCall({ data: { session_row_id: row, session_id: id || undefined, duration_seconds: duration } }).catch(
        () => {},
      );
    }

    sessionRef.current = { row: null, id: null };
    startedAtRef.current = 0;
    setMuted(false);
    closingRef.current = false;
  }, [endCall]);

  const hangUp = useCallback(async () => {
    await teardown();
    setStatus("ended");
  }, [teardown]);

  const resumeAudio = useCallback(async () => {
    try {
      await audioRef.current?.play();
      setNeedsAudioTap(false);
    } catch {
      setNeedsAudioTap(true);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const track = streamRef.current?.getAudioTracks?.()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMuted(!track.enabled);
  }, []);

  const readEvent = useCallback((event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    const type = message?.type;
    reportVoiceActivity(message);
    if (type === "session.input_transcript.delta" && message.delta) {
      setCaptions((current) => ({ ...current, you: `${current.you}${message.delta}`.slice(-1200) }));
    } else if (type === "session.output_transcript.delta" && message.delta) {
      setCaptions((current) => ({ ...current, ada: `${current.ada}${message.delta}`.slice(-1200) }));
    } else if (type === "error") {
      setError("Something went wrong in the conversation. You can try again.");
    }
  }, []);

  const connect = useCallback(async () => {
    if (status === "connecting" || status === "live") return;
    setError("");
    setCaptions({ you: "", ada: "" });
    setStatus("connecting");

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      setError("I couldn't hear the microphone. Please allow it, or ask someone to help.");
      setStatus("error");
      return;
    }
    streamRef.current = stream;

    const peer = new RTCPeerConnection();
    peerRef.current = peer;
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));

    // The data channel must exist before the offer, or the offer carries no events.
    const channel = peer.createDataChannel("oai-events");
    channelRef.current = channel;
    channel.addEventListener("message", readEvent);
    channel.addEventListener("open", () => {
      channel.send(
        JSON.stringify({
          type: "session.commentary.append",
          delegation_id: null,
          content: "Begin the conversation now.",
        }),
      );
      setStatus("live");
    });

    peer.addEventListener("track", (event) => {
      const [remote] = event.streams || [];
      if (!audioRef.current || !remote) return;
      audioRef.current.srcObject = remote;
      audioRef.current.play().catch(() => setNeedsAudioTap(true));
    });

    peer.addEventListener("connectionstatechange", () => {
      if (closingRef.current) return;
      if (["failed", "closed"].includes(peer.connectionState)) setStatus("ended");
    });

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);

    // A single offer and answer — wait for gathering to finish, never trickle.
    await new Promise((resolve) => {
      if (peer.iceGatheringState === "complete") return resolve();
      const done = () => {
        if (peer.iceGatheringState !== "complete") return;
        peer.removeEventListener("icegatheringstatechange", done);
        resolve();
      };
      peer.addEventListener("icegatheringstatechange", done);
      setTimeout(resolve, 4000);
    });

    try {
      const result = await startCall({ data: { sdp: peer.localDescription.sdp, language } });
      sessionRef.current = { row: result.session_row_id, id: result.session_id };
      startedAtRef.current = Date.now();
      await peer.setRemoteDescription({ type: "answer", sdp: result.sdp });
    } catch (failure) {
      const code = failure?.status;
      setError(
        code === 402
          ? "The assistant isn't available right now."
          : code === 429
            ? "It's busy right now. Please try again in a moment."
            : code === 403
              ? "Talking isn't turned on for this care space."
              : "I couldn't connect just now. Please try again.",
      );
      setStatus("error");
      await teardown();
    }
  }, [language, readEvent, startCall, status, teardown]);

  useEffect(() => {
    const leave = () => {
      teardown();
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      teardown();
    };
  }, [teardown]);

  const transcript = [
    captions.you ? `Them: ${captions.you}` : "",
    captions.ada ? `${COMPANION_NAME}: ${captions.ada}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    status,
    error,
    muted,
    captions,
    transcript,
    needsAudioTap,
    audioRef,
    connect,
    hangUp,
    toggleMute,
    resumeAudio,
  };
}
