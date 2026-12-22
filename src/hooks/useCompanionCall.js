import { useCallback, useEffect, useRef, useState } from "react";
import { COMPANION_NAME } from "@/lib/companion-persona";
import { useLanguage } from "@/lib/language";
import { addDelta, joinTurns, speakerFor, toolsUnavailable } from "@/lib/transcript-turns";
import { endCompanionCall, startCompanionCall } from "@/lib/fns/companion-call";

/**
 * One spoken conversation, held in one place.
 *
 * Audio goes straight from the microphone to the voice model over WebRTC — the
 * app only exchanges a single offer and answer. Captions are built from the
 * session's own transcript events so a person with hearing loss can follow, and
 * hanging up always closes both the platform session and the session record.
 *
 * The conversation itself is kept as turns, not as two running strings: a
 * caregiver reading a saved conversation needs to see who answered what, and
 * the earlier shape of this hook threw that away along with everything past the
 * last 1200 characters a side. `transcript-turns.js` holds that logic, where it
 * can be tested without a browser.
 */
export default function useCompanionCall({ openingQuestion = "" } = {}) {
  const { language, t } = useLanguage();
  const startCall = startCompanionCall;
  const endCall = endCompanionCall;

  const [status, setStatus] = useState("idle"); // idle | connecting | live | ended | error
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);
  const [captions, setCaptions] = useState({ you: "", ada: "" });
  const [turns, setTurns] = useState([]);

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
    if (type === "error") {
      // Every session opens with
      //   responses_validation_failed - "Error retrieving tool list from MCP
      //   server: 'app'. Http status code: 424"
      // because this app has no MCP server. It is not fatal: the session stays
      // up and Ada then greets the person and talks normally, with no tools.
      //
      // This used to end the call, on the reasoning that a companion who
      // cannot reach the care space is a stranger rather than a quieter
      // companion. That was right at the time and is wrong now: the call
      // carries the care space's own records in its opening message, so she
      // knows their name, their day and their memories without a single tool.
      // Ending the call instead left the person with an error where a
      // conversation would have worked.
      //
      // So it is ignored. The session record still shows the call happened,
      // and the persona already says plainly that she cannot do things.
      if (toolsUnavailable(message)) return;
      setError("Something went wrong in the conversation. You can try again.");
      return;
    }
    const who = speakerFor(type);
    if (!who || !message.delta) return;
    // On screen, the last stretch of each side is all that fits and all that
    // helps. What is kept is the turns, which lose nothing.
    setCaptions((current) => ({ ...current, [who]: `${current[who]}${message.delta}`.slice(-1200) }));
    setTurns((current) => addDelta(current, who, message.delta));
  }, [teardown]);

  const connect = useCallback(async () => {
    if (status === "connecting" || status === "live") return;
    setError("");
    setCaptions({ you: "", ada: "" });
    setTurns([]);
    setStatus("connecting");

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      setError(t("voiceErrNoMicrophone"));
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
      const result = await startCall({
        data: {
          sdp: peer.localDescription.sdp,
          language,
          // An option on the hook, never an argument to `connect`: `connect` is
          // passed straight to onClick in two places, so an argument there
          // would be a DOM event.
          ...(openingQuestion ? { opening_question: openingQuestion.slice(0, 300) } : {}),
        },
      });
      sessionRef.current = { row: result.session_row_id, id: result.session_id };
      startedAtRef.current = Date.now();
      await peer.setRemoteDescription({ type: "answer", sdp: result.sdp });
    } catch (failure) {
      const code = failure?.status;
      // The server now says what actually went wrong - out of credits, busy,
      // settings rejected - and three of those never succeed on a retry. Its
      // sentence is used when there is one, because "please try again" to a
      // person whose family is out of AI credits is asking them to press a
      // button until they give up.
      // The server sends a key for the sentence, not only the sentence: its
      // English `message` is a fallback for refusals that have no key yet, and
      // showing that to a Hindi or Marathi speaker is the bug this replaces.
      const said = typeof failure?.message === "string" ? failure.message.trim() : "";
      const key =
        typeof failure?.messageKey === "string" && failure.messageKey
          ? failure.messageKey
          : code === 402
            ? "voiceErrCredits"
            : code === 429
              ? "voiceErrBusy"
              : code === 403
                ? "voiceErrNotTurnedOn"
                : "";
      setError(key ? t(key) : said && said !== "Failed to fetch" ? said : t("voiceErrConnect"));
      setStatus("error");
      await teardown();
    }
  }, [language, openingQuestion, readEvent, startCall, status, t, teardown]);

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

  const transcript = joinTurns(turns, { you: "Them", ada: COMPANION_NAME });

  return {
    status,
    error,
    muted,
    captions,
    turns,
    transcript,
    needsAudioTap,
    audioRef,
    connect,
    hangUp,
    toggleMute,
    resumeAudio,
  };
}