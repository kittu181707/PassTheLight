import { useEffect, useState, useRef } from "react";
import { Check, Copy, Download, RefreshCw, X } from "lucide-react";
import type { ResponseBody } from "@ptl/shared";
import { sound } from "./engine/audio";
import { request, type Config } from "./lib/api";
import type { Session } from "./lib/session";
import "./styles/keepsake.css";

type Film = ResponseBody<"film">;
type Props = { session: Session; config: Config; host: boolean; title: string };

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413" />
    </svg>
  );
}

export default function Keepsake({
  session,
  config,
  host,
  title,
  close,
  signal,
}: Props & { close: () => void; signal?: string }) {
  const [film, show] = useState<Film>();
  const [error, report] = useState(""),
    [busy, setBusy] = useState(false),
    [copied, setCopied] = useState(false);
  const modal = useRef<HTMLDialogElement>(null),
    player = useRef<HTMLVideoElement>(null);
  const generation = useRef(0);
  const status = film?.status;

  const shareUrl = location.origin;
  const shareText = `We lit our Christmas tree together across cities on Pass the Light — "${title}". Different places. Same Christmas.`;
  const xShare = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;
  const waShare = `https://wa.me/?text=${encodeURIComponent(shareText + " " + shareUrl)}`;

  async function copyShare() {
    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      report("Copy the link manually: " + shareUrl);
    }
  }

  async function load(start = false) {
    if (start && (!host || busy)) return;
    const ticket = ++generation.current;
    setBusy(true);
    report("");
    try {
      const data = start
        ? await request(config, "render", {}, { session })
        : await request(config, "film", {}, { session });
      if (ticket === generation.current) show(data);
    } catch {
      if (ticket === generation.current)
        report(
          "We couldn’t reach the film service. Your tree is safe. Check again in a moment.",
        );
    } finally {
      if (ticket === generation.current) setBusy(false);
    }
  }
  useEffect(() => {
    modal.current?.showModal();
    void load();
    return () => {
      generation.current++;
      sound.duck(false);
    };
  }, [session.code, session.participantId, config, signal]);
  useEffect(() => {
    if (busy || error || !film || status === "exhausted") return;
    if (host && status === "failed") return;
    const timeout = window.setTimeout(
      () => {
        if (!document.hidden) void load();
      },
      status === "ready" ? 840000 : 6500,
    );
    const resume = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [film, host, busy, error, status]);
  return (
    <div className="film">
      <dialog
        ref={modal}
        className="panel cinema"
        aria-label="Your keepsake film"
        onClose={() => {
          sound.duck(false);
          close();
        }}
      >
        <button
          className="close"
          aria-label="Close film"
          onClick={() => modal.current?.close()}
        >
          <X />
        </button>
        <div className="eyebrow">Pass the Light · A Christmas film</div>
        <h1>{title}</h1>
        {status === "ready" && film?.url && (
          <>
            <video
              ref={player}
              key={film.url}
              controls
              playsInline
              preload="metadata"
              aria-label="Christmas keepsake"
              src={film.url}
              onPlay={() => sound.duck(true)}
              onPause={() => sound.duck(false)}
              onEnded={() => sound.duck(false)}
              onError={() => {
                sound.duck(false);
                report(
                  "The playback link may have expired. Refresh it or download the MP4.",
                );
              }}
            />
            <div className="filmActions">
              <a
                className="primary"
                href={film.download}
                download="Pass-the-Light.mp4"
              >
                <Download />
                Download MP4
              </a>
              <div className="filmShare" role="group" aria-label="Share">
                <a
                  className="shareIcon"
                  href={xShare}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Share on X"
                  title="Share on X"
                >
                  <XIcon />
                </a>
                <a
                  className="shareIcon whatsapp"
                  href={waShare}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Share on WhatsApp"
                  title="Share on WhatsApp"
                >
                  <WhatsAppIcon />
                </a>
                <button
                  className="shareIcon"
                  type="button"
                  onClick={() => void copyShare()}
                  aria-label={copied ? "Link copied" : "Copy share link"}
                  title={copied ? "Copied!" : "Copy share link"}
                >
                  {copied ? <Check /> : <Copy />}
                </button>
              </div>
            </div>
            <p>
              Download keeps the private MP4 for your circle. Share buttons post
              a festive link without exposing personal photos or voices.
            </p>
          </>
        )}
        {status === "rendering" && (
          <>
            <div className="filmShine" aria-hidden>
              ✦
            </div>
            <h2 role="status">Making your film… about 30 seconds</h2>
            <p>
              We’re putting your memories to music. You can close this window
              and return to the same circle on this device.
            </p>
          </>
        )}
        {status === "exhausted" && (
          <p>
            We couldn’t finish this film after three attempts. Your ornaments
            and wishes are still on the tree.
          </p>
        )}
        {status === "failed" && (
          <>
            <p role="alert">
              The film didn’t finish. Your memories are still on the tree.
            </p>
            {host && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => void load(true)}
              >
                Try again
              </button>
            )}
          </>
        )}
        {busy && !film && <p>Checking your circle…</p>}
        {error && <p role="alert">{error}</p>}
        {(error || status === "ready" || (!host && status !== "rendering")) && (
          <button
            className="refreshFilm"
            disabled={busy}
            onClick={() => void load()}
          >
            <RefreshCw />
            {status === "ready" ? "Refresh private links" : "Check film status"}
          </button>
        )}
      </dialog>
    </div>
  );
}
