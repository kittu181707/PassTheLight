const Keepsake = lazy(() => import("./Keepsake"));
import { lazy, Suspense } from "react";
import { Globe2 } from "lucide-react";
import { Schedule, localDate } from "./Schedule";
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
  const [silent, hint] = useState(!sound.unlocked);
  useEffect(() => {
    const unlock = () => {
      sound.unlock();
      hint(false);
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
  const at = circle.lightAt ?? circle.scheduledFor;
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
  async function light(when?: number) {
    if (!isHost || pending || at || star.state !== "held") return;
    if (
      !ready &&
      !window.confirm(
        participants.filter((p) => p.contributed).length +
          " of " +
          participants.length +
          " have held the star. Light the tree anyway?",
      )
    )
      return;
    setPending(true);
    setError("");
    try {
      const { lightAt, serverNow } = await request(
        config,
        "light",
        { at: when, force: ready ? undefined : true },
        { session },
      );
      if (when) {
        await refresh?.();
        return;
      }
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
    <div className="ritual" data-phase={phase}>
      {circle.isDemo && (
        <section className="simulation">
          <span>3 simulated friends</span>
          {!at && (
            <button onClick={() => pairing.current?.showModal()}>
              <QrCode />
              Pair phone
            </button>
          )}
          {!at && cast.missing && (
            <strong>
              Keep the original demo tab open to run guided passes.
            </strong>
          )}
          {!at && cast.message && (
            <button onClick={cast.retry}>{cast.message} Retry</button>
          )}
        </section>
      )}
      {!at ? (
        <div className={"playStage " + (watching ? "spectator" : "player")}>
          <Fir data={data} lit={false} passive={!watching} />
          <Journey
            hidden={watching}
            data={data}
            config={config}
            session={session}
          />
          <Members data={data} />
          <div className="stageActions">
            {silent && !sound.muted && (
              <button onClick={() => sound.unlock()}>Tap for sound</button>
            )}
            {isHost && !circle.readyAt && star.state === "held" && (
              <button
                className="secondary"
                disabled={pending || connection === "offline"}
                onClick={() => light()}
              >
                Light anyway
              </button>
            )}
            {isHost && ready && (
              <>
                <button
                  className="primary"
                  disabled={pending || connection === "offline"}
                  onClick={() => light()}
                >
                  Light the tree
                </button>
                <Schedule
                  disabled={pending || connection === "offline"}
                  onSchedule={light}
                />
              </>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        </div>
      ) : (
        <main className="treeView">
          <section>
            <div className="eyebrow">{circle.name}</div>
            <h1 aria-live="polite">
              {lit ? "Merry Christmas" : "All together now"}
            </h1>
            {!circle.lightAt || seconds > 10 ? (
              <strong className="localTime">{localDate(at)}</strong>
            ) : !lit ? (
              <p className="countIn" role="status">
                {seconds > 0 && seconds <= 3 ? seconds : "Gather around…"}
              </p>
            ) : (
              <>
                <p>Different places. Same Christmas.</p>
                <div className="ending">
                  <button
                    className="primary"
                    onClick={() => {
                      setOpen(true);
                      map.current?.showModal();
                    }}
                  >
                    <Globe2 />
                    See our route
                  </button>
                  <button
                    className="secondary filmTicket"
                    onClick={() => showFilm(true)}
                  >
                    Our film
                  </button>
                </div>
                <small role="status">
                  {circle.filmStatus === "ready"
                    ? "Film ready"
                    : circle.filmStatus === "failed" ||
                        circle.filmStatus === "exhausted"
                      ? "Film unavailable · Open for details"
                      : "Making your film… about 30 seconds"}
                </small>
                {new URLSearchParams(location.search).has("aws") && (
                  <small>Lighting frame · +{delta} ms from target</small>
                )}
              </>
            )}
          </section>
          <Fir data={data} lit={lit} />
        </main>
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
    </div>
  );
}
