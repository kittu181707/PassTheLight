import { useEffect, useRef, useState } from "react";
import { Camera, Plus, X } from "lucide-react";
import type { Ornament } from "@ptl/shared";
import { request, type Config } from "./lib/api";
import { photograph, sendMedia } from "./lib/upload";
import { useCircle } from "./lib/realtime/circle";
import type { Session } from "./lib/session";
import { sound } from "./engine/audio";
const palette = [
  "#ffcc73",
  "#e26776",
  "#7edbd5",
  "#aac2ff",
  "#f197ac",
  "#b7e591",
];
type Props = {
  session: Session;
  config: Config;
  memory: Ornament;
  voiceKey?: string;
  disabled: boolean;
};
export function Memory({ session, config, memory, voiceKey, disabled }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, write] = useState(memory.text ?? ""),
    [color, tint] = useState(memory.color);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string }>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const upload = useRef<AbortController | null>(null);
  useEffect(() => () => upload.current?.abort(), []);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.url);
    },
    [photo],
  );
  async function select(file: File) {
    setBusy(true);
    setError("");
    try {
      const blob = await photograph(file);
      if (dialog.current) setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("Choose a smaller JPEG, PNG or WebP photo.");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (busy || disabled) return;
    if (memory.text && !text.trim()) {
      setError("Enter a wish to replace the one you saved.");
      return;
    }
    const controller = new AbortController();
    upload.current = controller;
    setBusy(true);
    setError("");
    try {
      const photoKey = photo
        ? await sendMedia(
            config,
            session,
            { kind: "photo", contentType: "image/jpeg" },
            photo.blob,
            controller,
          )
        : undefined;
      const result = await request(
        config,
        "ornaments",
        { color, text: text.trim() || undefined, photoKey, voiceKey },
        { session, signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      useCircle.setState(({ snapshot }) =>
        snapshot?.circle.code === session.code
          ? {
              snapshot: {
                ...snapshot,
                ornaments: [
                  ...snapshot.ornaments.filter((o) => o.pid !== memory.pid),
                  result.ornament,
                ],
              },
            }
          : {},
      );
      sound.play("memory");
      setSaved(true);
      dialog.current?.close();
      setPhoto(undefined);
    } catch {
      setError(
        "Couldn’t save. Check your connection and make sure you still hold the star.",
      );
    } finally {
      setBusy(false);
    }
  }
  const image = photo?.url ?? memory.photoUrl;
  return (
    <>
      <button
        className="memoryButton"
        disabled={disabled}
        onClick={() => {
          write(memory.text ?? "");
          tint(memory.color);
          setPhoto(undefined);
          setError("");
          dialog.current?.showModal();
        }}
      >
        <i className="bauble" style={{ color: memory.color }} />
        {saved ? "Ornament saved · Edit" : "Personalize your ornament"}
      </button>
      <dialog
        ref={dialog}
        className="panel memory"
        aria-label="Your ornament"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <button
          className="close"
          disabled={busy}
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h1>Your ornament</h1>
        <p>
          Everyone in your circle can open it. A wish and photo are optional.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label>
            Christmas wish
            <textarea
              value={text}
              onChange={(e) => write(e.target.value)}
              required={!!memory.text}
              maxLength={140}
              placeholder="What do you wish for your circle?"
              disabled={busy}
            />
            <small>{text.length} / 140</small>
          </label>
          <div className="palette" role="group" aria-label="Ornament color">
            {[...new Set([memory.color, ...palette])].map((c) => (
              <button
                type="button"
                disabled={busy}
                key={c}
                aria-label={"Color " + c}
                aria-pressed={c === color}
                onClick={() => tint(c)}
              >
                <i className="bauble" style={{ color: c }} />
              </button>
            ))}
          </div>
          {image && (
            <img className="keepsake" alt="Ornament preview" src={image} />
          )}
          <label className="photoPick">
            <Camera />
            {image ? "Change photo" : "Add a photo"}
            <Plus />
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void select(file);
              }}
            />
          </label>
          {photo && (
            <button
              type="button"
              onClick={() => setPhoto(undefined)}
              disabled={busy}
            >
              Discard new photo
            </button>
          )}
          {voiceKey && (
            <small>This will also save your attached voice wish.</small>
          )}
          {error && <small role="alert">{error}</small>}
          <button className="primary" disabled={busy || disabled}>
            {busy ? "Preparing…" : "Save to the tree"}
          </button>
        </form>
      </dialog>
    </>
  );
}
