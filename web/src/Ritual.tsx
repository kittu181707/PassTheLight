const Keepsake = lazy(() => import("./Keepsake"));
import { lazy, Suspense } from "react";
import { Volume2, VolumeX, Copy, Globe2 } from "lucide-react";
import { ApiFailure } from "./lib/api";
import "./part3.css";
import { useEffect, useRef, useState } from "react";
import { deriveView } from "./phase";
import { Members } from "./Members";
import { sound } from "./engine/audio";
import { QrCode, X } from "lucide-react";
import type { Snapshot } from "@ptl/shared";
import { Journey } from "./Journey";
import { Fir, useLighting } from "./Tree";
import { useCast } from "./useCast";
import type { Session } from "./lib/session";
import { request, type Config } from "./lib/api";
import { useCircle } from "./lib/realtime/circle";
import "./ritual.css";

const Globe = lazy(() => import("./Globe"));
type Props = { data: Snapshot; session: Session; config: Config; qr: string };
export function Ritual({ data, session, config, qr }: Props) {
  const { star, circle, participants } = data;
  const cast = useCast(data, config, session);
  const [muted, mute] = useState(sound.muted),
    [copied, copy] = useState(false);
  useEffect(() => {
    const unlock = () => {
      sound.unlock();
    };
    window.addEventListener("click", unlock, { once: true });
    return () => window.removeEventListener("click", unlock);
  }, []);
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const map = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [film, showFilm] = useState(false);
  const pairing = useRef<HTMLDialogElement>(null);
  const host = participants.find((p) => p.isHost);
  const isHost = host?.id === session.participantId;
  const { refresh, confirm, connection, mode } = useCircle();
  const at = circle.lightAt;
  const ready =
    !!circle.readyAt &&
    star.state === "held" &&
    !participants.find((p) => p.id === star.ownerId)?.isBot;
  const { seconds, delta } = useLighting(circle.lightAt);
  const lit = seconds === 0;
  const phase = deriveView(
    data,
    session.participantId,
    lit ? Infinity : -1,
    film ? "film" : open ? "route" : undefined,
  );
  const watching = phase === "stage";

  useEffect(() => {
    if (mode === "incoming") {
      pairing.current?.close();
      map.current?.close();
    }
  }, [mode, star.version]);
  useEffect(() => {
    if (at) pairing.current?.close();
  }, [at]);
  useEffect(() => {
    if (at && seconds <= 10 && !lit) map.current?.close();
  }, [at, seconds, lit]);
  async function light() {
    if (!isHost || pending || at || !ready) return;
    setPending(true);
    setError("");
    try {
      const { lightAt, serverNow } = await request(
        config,
        "light",
        {},
        { session },
      );
      confirm?.({
        circle: session.code,
        type: "tree.countdown",
        at: serverNow,
        data: { lightAt, serverNow },
      });
    } catch (e) {
      setError(
        e instanceof ApiFailure
          ? e.message
          : "Couldn’t start the countdown. Check that everyone has held the star and try again.",
      );
      await refresh?.();
    } finally {
      setPending(false);
    }
  }
  return (
    <main
      className="ritual"
      data-phase={phase}
      data-focus={ready || !!at}
      data-lit={lit}
    >
      <div className="grove">
        <Fir data={data} lit={lit} passive={!lit} />
      </div>
      <div className="sceneTop" data-hud="top">
        <strong data-ellipsis>{circle.name}</strong>
        <span>
          {participants.length} <span className="peopleLabel">people</span>
        </span>
        {circle.isDemo && (
          <button
            aria-label="Pair phone"
            onClick={() => pairing.current?.showModal()}
          >
            <QrCode />
          </button>
        )}
        <button
          className="codeTag"
          aria-label="Copy invitation link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                location.origin + "/join/" + session.code,
              );
              copy(true);
              setTimeout(() => copy(false), 1800);
            } catch {
              setError("Share code " + session.code);
            }
          }}
        >
          <Copy />
          {copied ? "Copied" : session.code}
        </button>
        <button
          aria-label={muted ? "Enable sound" : "Mute sound"}
          onClick={() => {
            sound.mute(!muted);
            mute(!muted);
            if (muted) sound.play("memory");
          }}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
      </div>
      <Members data={data} />
      {!ready && !at && phase === "holding" && (
        <span className="sceneCaption" data-hud="caption">
          The light is yours
        </span>
      )}
      {!ready && !at && phase === "incoming" && (
        <span className="sceneCaption" data-hud="caption">
          Coming your way
        </span>
      )}
      <Journey
        lit={lit}
        hidden={watching}
        data={data}
        config={config}
        session={session}
      />
      {ready && !at && (
        <div data-hud="ready" className="action readyAction">
          {isHost ? (
            <button
              className="primary"
              disabled={pending || connection === "offline"}
              onClick={light}
            >
              Light the tree
            </button>
          ) : (
            <span role="status">
              Waiting for {host?.name} to light the tree
            </span>
          )}
        </div>
      )}
      {!!at && (
        <h1 data-hud="greeting" className="greeting" aria-live="polite">
          {lit ? "Merry Christmas" : seconds > 0 && seconds <= 3 ? seconds : ""}
        </h1>
      )}
      {lit && (
        <div data-hud="ending" className="action ending">
          <button
            className="primary"
            onClick={() => {
              setOpen(true);
              map.current?.showModal();
            }}
          >
            <Globe2 />
            Our route
          </button>
          <button
            className="secondary filmTicket"
            onClick={() => showFilm(true)}
          >
            Our film
          </button>
          {new URLSearchParams(location.search).has("aws") && (
            <small>+{delta} ms</small>
          )}
        </div>
      )}
      {(error || cast.missing || cast.message) && (
        <div className="sceneError" role="alert">
          {error ||
            (cast.missing ? (
              "Keep the original demo tab open."
            ) : (
              <button onClick={cast.retry}>{cast.message} Retry</button>
            ))}
        </div>
      )}
      {film && (
        <Suspense fallback={<p>Opening film…</p>}>
          <Keepsake
            config={config}
            session={session}
            host={isHost}
            signal={circle.filmStatus}
            title={circle.name}
            close={() => showFilm(false)}
          />
        </Suspense>
      )}
      <dialog
        className="panel mapDialog"
        ref={map}
        aria-label="Journey globe"
        onClose={() => setOpen(false)}
      >
        <button
          className="close"
          aria-label="Close globe"
          onClick={() => map.current?.close()}
        >
          <X />
        </button>
        {open && circle.filmStatus === "ready" && (
          <button
            className="readyChip"
            onClick={() => {
              map.current?.close();
              showFilm(true);
            }}
          >
            Film ready · Watch
          </button>
        )}
        {open && (
          <Suspense fallback={<p>Loading globe…</p>}>
            <Globe
              session={session}
              participants={participants}
              config={config}
              count={star.hop}
            />
          </Suspense>
        )}
      </dialog>
      <dialog
        ref={pairing}
        className="panel pairing"
        aria-label="Pair your phone"
      >
        <button
          className="close"
          aria-label="Close"
          onClick={() => pairing.current?.close()}
        >
          <X />
        </button>
        <h1>Join by phone</h1>
        {qr && <img src={qr} width="220" alt="Scan to join the guided demo" />}
        <p>Or join with code {session.code}</p>
      </dialog>
    </main>
  );
}
