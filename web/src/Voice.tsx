import { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2, Upload } from "lucide-react";
import { request, type Config } from "./lib/api";
import type { Session } from "./lib/session";
type Clip = {
  audio: Blob;
  url: string;
  type: "audio/webm;codecs=opus" | "audio/webm" | "audio/mp4";
};
type Props = {
  config: Config;
  session: Session;
  disabled: boolean;
  update: (key: string | null | undefined) => void;
};
// undefined = silent, null = draft in progress, string = uploaded and ready.
export function Voice({ config, session, disabled, update }: Props) {
  const [phase, setPhase] = useState<
    "idle" | "prompt" | "recording" | "review" | "uploading" | "ready"
  >("idle");
  const [clip, setClip] = useState<Clip>(),
    [error, setError] = useState(""),
    [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null),
    generation = useRef(0),
    timer = useRef(0),
    upload = useRef<AbortController | null>(null);
  function release() {
    window.clearInterval(timer.current);
    const r = recorder.current;
    if (r?.state === "recording") r.stop();
    r?.stream.getTracks().forEach((t) => t.stop());
    recorder.current = null;
  }
  useEffect(
    () => () => {
      generation.current++;
      release();
      upload.current?.abort();
    },
    [],
  );
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );
  useEffect(() => {
    function stopWhenHidden() {
      if (document.hidden) release();
    }
    document.addEventListener("visibilitychange", stopWhenHidden);
    return () =>
      document.removeEventListener("visibilitychange", stopWhenHidden);
  }, []);
  function remove() {
    generation.current++;
    release();
    upload.current?.abort();
    setError("");
    setClip(undefined);
    setPhase("idle");
    update(undefined);
  }
  async function record() {
    const id = ++generation.current;
    setError("");
    setPhase("prompt");
    update(null);
    let stream: MediaStream | undefined;
    try {
      const type = (
        ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"] as const
      ).find((t) => MediaRecorder.isTypeSupported(t));
      if (!type) throw Error();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (id !== generation.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (document.hidden) throw Error();
      const r = new MediaRecorder(stream, {
        mimeType: type,
        audioBitsPerSecond: 96000,
      });
      recorder.current = r;
      const parts: Blob[] = [];
      r.ondataavailable = (e) => parts.push(e.data);
      r.onerror = () => {
        if (id === generation.current) {
          remove();
          setError("Recording stopped. Try again or pass silently.");
        }
      };
      r.onstop = () => {
        if (id !== generation.current) return;
        release();
        const audio = new Blob(parts, { type });
        if (!audio.size || audio.size > 2000000) {
          remove();
          setError("Try a shorter wish or pass silently.");
          return;
        }
        setClip({ audio, type, url: URL.createObjectURL(audio) });
        setPhase("review");
      };
      r.start();
      setPhase("recording");
      setSeconds(0);
      const start = performance.now();
      timer.current = window.setInterval(() => {
        const elapsed = performance.now() - start;
        setSeconds(Math.floor(elapsed / 1000));
        if (elapsed >= 29900) release();
      }, 100);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (id === generation.current) {
        remove();
        setError("Microphone unavailable. You can still pass silently.");
      }
    }
  }
  async function attach() {
    if (!clip) return;
    const id = generation.current;
    const controller = new AbortController();
    upload.current = controller;
    setError("");
    setPhase("uploading");
    try {
      const { url, fields, key } = await request(
        config,
        "uploads",
        { kind: "voice", contentType: clip.type },
        { session, signal: controller.signal },
      );
      const form = new FormData();
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      form.append("file", clip.audio, key.split("/").pop());
      const timeout = window.setTimeout(() => controller.abort(), 25000);
      try {
        const result = await fetch(url, {
          method: "POST",
          body: form,
          signal: controller.signal,
        });
        if (!result.ok) throw Error();
      } finally {
        clearTimeout(timeout);
      }
      if (id === generation.current) {
        setPhase("ready");
        update(key);
      }
    } catch {
      if (id === generation.current) {
        setPhase("review");
        setError("Upload interrupted. Retry or remove the wish.");
      }
    }
  }
  return (
    <div className="voice">
      {phase === "idle" && (
        <button disabled={disabled} onClick={record}>
          <Mic />
          Record a wish · Optional
        </button>
      )}
      {phase === "prompt" && <span>Waiting for microphone…</span>}
      {phase === "recording" && (
        <button onClick={release}>
          <Square />
          Stop · {seconds} / 30s
        </button>
      )}
      {clip && <audio aria-label="Preview your wish" controls src={clip.url} />}
      {phase === "review" && (
        <button onClick={attach} disabled={disabled}>
          <Upload />
          Attach to star
        </button>
      )}
      {phase === "uploading" && <span>Attaching…</span>}
      {phase === "ready" && <span>Wish attached</span>}
      {phase !== "idle" && (
        <>
          <button
            disabled={disabled && phase === "ready"}
            aria-label="Remove wish and pass silently"
            onClick={remove}
          >
            <Trash2 />
            Remove
          </button>
          <small>
            Your circle can hear this wish on your ornament once you pass.
          </small>
        </>
      )}
      {error && <small role="status">{error}</small>}
    </div>
  );
}
