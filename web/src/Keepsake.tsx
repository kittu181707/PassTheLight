import { useEffect, useState, useRef } from "react";
import { Download, RefreshCw, X } from "lucide-react";
import type { ResponseBody } from "@ptl/shared";
import { request, type Config } from "./lib/api";
import type { Session } from "./lib/session";
import "./keepsake.css";
type Film = ResponseBody<"film">;
type Props = { session: Session; config: Config; host: boolean; title: string };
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
    [busy, setBusy] = useState(false);
  const modal = useRef<HTMLDialogElement>(null),
    player = useRef<HTMLVideoElement>(null);
  const generation = useRef(0);
  const status = film?.status;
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
        onClose={close}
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
              onError={() =>
                report(
                  "The playback link may have expired. Refresh it or download the MP4.",
                )
              }
            />
            <a
              className="primary"
              href={film.download}
              download="Pass-the-Light.mp4"
            >
              <Download />
              Download MP4
            </a>
            <p>
              Anyone with the file can watch it. Share privately with your
              circle.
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
