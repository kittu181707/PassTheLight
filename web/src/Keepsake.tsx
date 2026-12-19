import { useEffect, useState, useRef } from "react";
import { Clapperboard, Download, Play, RefreshCw, X } from "lucide-react";
import type { ResponseBody } from "@ptl/shared";
import { request, type Config } from "./lib/api";
import type { Session } from "./lib/session";
import "./keepsake.css";
type Film = ResponseBody<"film">;
type Props = { session: Session; config: Config; host: boolean; title: string };
export function Keepsake({ session, config, host, title }: Props) {
  const [film, show] = useState<Film>();
  const [error, report] = useState(""),
    [confirmed, consent] = useState(false),
    [busy, setBusy] = useState(false);
  const modal = useRef<HTMLDialogElement>(null),
    player = useRef<HTMLVideoElement>(null);
  const generation = useRef(0);
  const status = film?.status;
  async function load(start = false) {
    if (start && (!host || !confirmed || busy)) return;
    const ticket = ++generation.current;
    setBusy(true);
    report("");
    try {
      const data = start
        ? await request(config, "render", { confirmed: true }, { session })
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
    void load();
    return () => {
      generation.current++;
    };
  }, [session.code, session.participantId, config]);
  useEffect(() => {
    if (busy || error || !film || status === "ready" || status === "exhausted")
      return;
    if (host && status !== "rendering") return;
    const timeout = window.setTimeout(
      () => {
        if (!document.hidden) void load();
      },
      status === "rendering" ? 6500 : 30000,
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
  function open() {
    modal.current?.showModal();
    void load();
  }
  return (
    <div className="film">
      <button className="filmTicket" onClick={open}>
        {status === "ready" ? <Play /> : <Clapperboard />}
        <span>
          <strong>
            {status === "ready"
              ? "Watch your film"
              : status === "rendering"
                ? "Making your film…"
                : "Christmas keepsake"}
          </strong>
          <small>
            {status === "ready"
              ? "Play or download · MP4"
              : status === "rendering"
                ? "You can return to this circle later"
                : "Your journey in pictures and sound"}
          </small>
        </span>
      </button>
      <dialog
        ref={modal}
        className="panel cinema"
        aria-label="Your keepsake film"
        onClose={() => {
          player.current?.pause();
          consent(false);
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
            <h2 role="status">Making your keepsake…</h2>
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
        {(status === "idle" || status === "failed") && (
          <>
            {status === "failed" && (
              <p role="alert">
                The last render didn’t finish. Your memories are still here.
              </p>
            )}
            <p>
              Follow the star across the globe, hear each voice wish and watch
              the tree light up again.
            </p>
            {host ? (
              <>
                <label className="filmConsent">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => consent(e.target.checked)}
                  />
                  Everyone agrees to include their names, cities, saved photos,
                  wishes and voice notes in an MP4 that anyone in this circle
                  can download. No camera footage is included.
                </label>
                <button
                  className="primary"
                  disabled={!confirmed || busy || !!error}
                  onClick={() => void load(true)}
                >
                  <Clapperboard />
                  {status === "failed" ? "Retry film" : "Create our film"}
                </button>
              </>
            ) : (
              <p>The host can create the film once everyone agrees.</p>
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
