import { useEffect, useRef, useState } from "react";
import { TreePine, Star, QrCode, X } from "lucide-react";
import type { Snapshot } from "@ptl/shared";
import { Journey } from "./Journey";
import { Fir, useLighting } from "./Tree";
import { useCast } from "./useCast";
import type { Session } from "./lib/session";
import { request, type Config } from "./lib/api";
import { useCircle } from "./lib/realtime/circle";
import "./ritual.css";

type Props = { data: Snapshot; session: Session; config: Config; qr: string };
export function Ritual({ data, session, config, qr }: Props) {
  const { star, circle, participants } = data;
  const cast = useCast(data, config, session);
  const [view, show] = useState(false);
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const pairing = useRef<HTMLDialogElement>(null);
  const host = participants.find((p) => p.isHost);
  const isHost = host?.id === session.participantId;
  const { refresh, confirm, connection, mode } = useCircle();
  const at = circle.lightAt;
  const ready =
    !!circle.readyAt &&
    star.state === "held" &&
    !participants.find((p) => p.id === star.ownerId)?.isBot;
  const { seconds, delta } = useLighting(at);
  const lit = seconds === 0;
  const tree = view || !!at;
  const remaining = participants.filter((p) => !p.contributed);
  useEffect(() => {
    if (mode === "incoming") {
      pairing.current?.close();
      show(false);
    }
  }, [mode, star.version]);
  useEffect(() => {
    if (at) pairing.current?.close();
  }, [at]);
  async function light() {
    if (!isHost || !ready || pending || at) return;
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
    } catch {
      setError(
        "Couldn’t start the countdown. Check that everyone has held the star and try again.",
      );
      await refresh?.();
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="ritual">
      {circle.isDemo && (
        <section className="simulation">
          <span>
            Guided simulation: 3 friends are simulated.{" "}
            {!at && "Scan the QR to add your own phone as a real participant."}
          </span>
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
      {!at && (
        <nav aria-label="Circle view">
          <button aria-pressed={!tree} onClick={() => show(false)}>
            <Star />
            {mode === "incoming" ? "Catch the star" : "Journey"}
          </button>
          <button aria-pressed={tree} onClick={() => show(true)}>
            <TreePine />
            {ready ? "Tree ready" : "Our tree"} ·{" "}
            {participants.length - remaining.length}/{participants.length}
          </button>
        </nav>
      )}
      {!at && (
        <div hidden={tree}>
          {ready && isHost && (
            <button className="readyLink" onClick={() => show(true)}>
              Everyone’s here. Open the tree to start the countdown →
            </button>
          )}
          <Journey
            hidden={tree}
            data={data}
            config={config}
            session={session}
          />
        </div>
      )}
      {tree && (
        <main className="treeView">
          <section>
            <div className="eyebrow">{circle.name}</div>
            <h1 aria-live="polite">
              {lit
                ? "Merry Christmas"
                : at
                  ? "All together now"
                  : ready
                    ? "Everyone’s here"
                    : "Our Christmas tree"}
            </h1>
            {at && !lit ? (
              <p className="countIn" role="status">
                {seconds > 3
                  ? "Gather around the tree…"
                  : seconds > 0
                    ? seconds
                    : "Get ready…"}
              </p>
            ) : (
              <p>
                {lit
                  ? "Different places. Same Christmas."
                  : remaining.length
                    ? "Still to hold the light · " +
                      remaining.map((p) => p.name).join(", ")
                    : !ready
                      ? "Waiting for the star to land."
                      : isHost
                        ? "Start an eight-second countdown for everyone."
                        : "Waiting for " + host?.name + " to light the tree."}
              </p>
            )}
            {ready && isHost && !at && (
              <button
                className="primary"
                disabled={pending || connection === "offline"}
                onClick={light}
              >
                {pending ? "Gathering everyone…" : "Light the tree"}
                <TreePine />
              </button>
            )}
            {error && !at && <p role="alert">{error}</p>}
            {!at && mode === "incoming" && (
              <button className="primary" onClick={() => show(false)}>
                Catch the star
              </button>
            )}
            {lit && <div className="greeting">✦</div>}
            {(!at || lit) && (
              <small>Open a glass ornament to revisit its memory.</small>
            )}
            {at &&
              delta !== undefined &&
              new URLSearchParams(location.search).has("aws") && (
                <small>Lighting frame · +{delta} ms from target</small>
              )}
          </section>
          <Fir data={data} lit={lit} />
        </main>
      )}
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
