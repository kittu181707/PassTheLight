import { Memory } from "./Memory";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Link2,
  RotateCcw,
  UsersRound,
} from "lucide-react";
import type { Snapshot, ResponseBody } from "@ptl/shared";
import type { Session } from "./lib/session";
import { ApiFailure, request, serverTime, type Config } from "./lib/api";
import { useCircle } from "./lib/realtime/circle";
import { localState } from "./lib/realtime/reconcile";
import type { StarEngine } from "./engine/StarEngine";
import { flick } from "./engine/motion";
import { sound } from "./engine/audio";
import { StarStage } from "./StarStage";
import { nextRecipient, secondsToRecall } from "./handoff";
import { Voice } from "./Voice";
import "./journey.css";

type Props = {
  hidden: boolean;
  config: Config;
  session: Session;
  data: Snapshot;
};
function Recall({
  start,
  onClick,
  disabled,
}: {
  start?: number;
  onClick: () => void;
  disabled: boolean;
}) {
  const [since] = useState(() => start ?? serverTime());
  const [left, setLeft] = useState(() => secondsToRecall(since, serverTime()));
  useEffect(() => {
    const timer = window.setInterval(
      () => setLeft(secondsToRecall(start ?? since, serverTime())),
      500,
    );
    return () => clearInterval(timer);
  }, [start, since]);
  return left ? (
    <small>Recall available in {left}s</small>
  ) : (
    <button className="secondary" disabled={disabled} onClick={onClick}>
      <RotateCcw />
      Recall star
    </button>
  );
}
export function Journey({ config, session, data, hidden }: Props) {
  const { star, participants, circle } = data;
  const { connection, confirm, refresh } = useCircle();
  const me = session.participantId,
    mode = localState(star, me);
  const flight = star.state === "in_flight" ? star : null;
  const find = (id: string) => participants.find((p) => p.id === id);
  const name = (id: string) =>
    id === me
      ? "You"
      : id === "ANY"
        ? "anyone"
        : (find(id)?.name ?? "A friend");
  const [choice, choose] = useState<{ version: number; id: string }>();
  const to =
    choice?.version === star.version
      ? choice.id
      : nextRecipient(participants, me);
  const [key, setKey] = useState<string | null>();
  const [received, setReceived] = useState<{ id: string; url?: string }>();
  const [pending, setPending] = useState(""),
    [notice, setNotice] = useState("");
  const lock = useRef(false),
    engine = useRef<StarEngine | null>(null);
  const [hops, setHops] = useState<ResponseBody<"journey">["hops"]>([]);
  const [copied, setCopied] = useState(false);
  const busy = !!pending || connection === "offline" || circle.status === "lit";
  const memory = data.ornaments.find((o) => o.pid === me);
  const canPass = !busy && key !== null;
  const lastId = star.state === "held" ? star.lastTransferId : undefined;
  // Recover the transfer-specific playback link after a reload or a lost reply.
  // The API treats a retry by the current owner as an idempotent read.
  useEffect(() => {
    if (
      !lastId ||
      mode !== "holding" ||
      received?.id === lastId ||
      pending ||
      connection === "offline"
    )
      return;
    const stop = new AbortController();
    void request(
      config,
      "catch",
      { transferId: lastId },
      { session, signal: stop.signal },
    )
      .then((result) => {
        if (!stop.signal.aborted && result.alreadyCaught)
          setReceived({ id: lastId, url: result.voiceUrl });
      })
      .catch(() => {
        if (!stop.signal.aborted) setNotice("Couldn’t restore the last wish.");
      });
    return () => stop.abort();
  }, [
    config,
    session.code,
    session.participantId,
    lastId,
    mode,
    received?.id,
    pending,
    connection,
  ]);
  const prior = useRef(flight);
  useEffect(() => {
    if (mode !== "holding") setKey(undefined);
    if (
      mode === "watching" &&
      prior.current?.toId === "ANY" &&
      prior.current.fromId !== me &&
      prior.current.transferId === lastId
    )
      setNotice("Too late, someone caught it.");
    prior.current = flight;
  }, [star.version, mode, me, lastId, flight]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    if (!star.hop || (mode !== "watching" && mode !== "outgoing")) return;
    const stop = new AbortController();
    void request(config, "journey", {}, { session, signal: stop.signal })
      .then((result) => {
        if (!stop.signal.aborted) setHops(result.hops.slice(-3));
      })
      .catch(() => {});
    return () => stop.abort();
  }, [config, session.code, session.participantId, star.hop, mode]);
  function begin(label: string) {
    if (
      lock.current ||
      busy ||
      useCircle.getState().snapshot?.star.version !== star.version
    )
      return false;
    lock.current = true;
    setPending(label);
    setNotice("");
    return true;
  }
  function done() {
    setPending("");
    lock.current = false;
  }
  async function failure(e: unknown, conflict: string) {
    const message =
      e instanceof ApiFailure && e.status === 409
        ? conflict
        : "Connection interrupted. Checking the star’s position…";
    setNotice(message);
    await refresh?.();
  }
  async function pass(vx: number, vy: number) {
    if (mode !== "holding" || !canPass || !begin("Passing…")) return;
    const { edge, spin } = engine.current?.release(vx, vy) ?? flick(vx, vy);
    navigator.vibrate?.(24);
    try {
      const result = await request(
        config,
        "throw",
        { to, edge, spin, voiceKey: key ?? undefined },
        { session },
      );
      confirm?.({
        type: "star.thrown",
        circle: session.code,
        at: result.serverNow,
        version: result.version,
        data: {
          fromId: me,
          toId: to,
          edge,
          spin,
          transferId: result.transferId,
          hasVoice: !!key,
        },
      });
      setKey(undefined);
      choose(undefined);
      setReceived(undefined);
    } catch (e) {
      await failure(e, "The star has moved. Checking who has it now…");
      if (useCircle.getState().mode === "holding") engine.current?.reset();
    } finally {
      done();
    }
  }
  async function catchStar() {
    if (!flight || mode !== "incoming" || !begin("Catching…")) return;
    const { transferId, fromId } = flight;
    const take = () => request(config, "catch", { transferId }, { session });
    try {
      const result = await take().catch((e) => {
        if ((e instanceof ApiFailure && e.status < 500) || !navigator.onLine)
          throw e;
        return take();
      });
      confirm?.({
        type: "star.caught",
        circle: session.code,
        at: result.serverNow,
        version: result.version,
        data: { transferId, fromId, toId: me, hop: star.hop + 1 },
      });
      setReceived({ id: transferId, url: result.voiceUrl });
      navigator.vibrate?.([18, 38, 32]);
      if (!engine.current) sound.play("catch");
      setNotice(
        result.alreadyCaught
          ? "The star is already yours."
          : "You caught the light!",
      );
    } catch (e) {
      await failure(e, "Too late, someone caught it.");
    } finally {
      done();
    }
  }
  async function recall() {
    if (!flight || !begin("Recalling…")) return;
    const { transferId, fromId } = flight;
    try {
      const result = await request(
        config,
        "recall",
        { transferId },
        { session },
      );
      confirm?.({
        type: "star.recalled",
        circle: session.code,
        at: result.serverNow,
        version: result.version,
        data: { transferId, ownerId: fromId },
      });
      setNotice(
        "The star is back with " + (fromId === me ? "you" : name(fromId)) + ".",
      );
    } catch (e) {
      await failure(e, "The star has already moved.");
    } finally {
      done();
    }
  }
  async function invite() {
    try {
      await navigator.clipboard.writeText(
        location.origin + "/join/" + session.code,
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setNotice("Share circle code " + session.code);
    }
  }
  const title =
    mode === "holding"
      ? "The light is yours"
      : mode === "incoming"
        ? "Catch the light"
        : mode === "outgoing"
          ? "Waiting for " + name(flight!.toId) + "…"
          : flight
            ? "The light is travelling"
            : name(star.ownerId) + " holds the light";
  const hint =
    mode === "holding"
      ? "Choose someone, then flick the star."
      : mode === "incoming"
        ? "From " +
          name(flight!.fromId) +
          " · Hold or swipe to catch" +
          (flight!.hasVoice ? " · Voice wish inside" : "")
        : flight
          ? name(flight.fromId) + " → " + name(flight.toId)
          : find(star.ownerId)?.city.name;
  return (
    <main className="journey">
      <div className="journeyMeta">
        <span>
          <UsersRound />
          {participants.length} · {circle.name}
        </span>
        <button onClick={invite} aria-label="Copy invitation link">
          {copied ? <Check /> : <Link2 />}
          {copied ? "Copied" : session.code}
        </button>
      </div>
      <div aria-live="polite">
        <h1>{title}</h1>
        <p>{hint}</p>
      </div>
      <StarStage
        hidden={hidden}
        controller={engine}
        star={star}
        mode={mode}
        disabled={busy || (mode === "holding" && !canPass)}
        onThrow={pass}
        onCatch={catchStar}
      />
      <section className="handoff">
        <div role="status">
          {pending ||
            notice ||
            (connection !== "live" ? "Reconnecting to your circle…" : "")}
        </div>
        {mode === "holding" && (
          <>
            {received?.url && received.id === lastId && (
              <label className="playback">
                A wish for you
                <audio controls src={received.url} preload="metadata" />
              </label>
            )}
            <div className="people" role="group" aria-label="Pass to">
              {[
                ...participants
                  .filter((p) => p.id !== me)
                  .map((p) => ({ ...p, label: p.name })),
                { id: "ANY", color: "#ffda94", label: "Anyone" },
              ].map((p) => (
                <button
                  key={p.id}
                  disabled={busy}
                  aria-pressed={to === p.id}
                  onClick={() => choose({ version: star.version, id: p.id })}
                >
                  <i style={{ background: p.color }} />
                  {p.label}
                </button>
              ))}
            </div>
            <div className="extras">
              {memory && (
                <Memory
                  config={config}
                  session={session}
                  memory={memory}
                  voiceKey={key ?? undefined}
                  disabled={busy || key === null}
                />
              )}
              <Voice
                hidden={hidden}
                key={star.version}
                config={config}
                session={session}
                update={setKey}
                disabled={busy}
              />
            </div>
            <button
              className="primary"
              disabled={!canPass}
              onClick={() => pass(1250, -600)}
            >
              Throw to {name(to)} <ArrowUpRight />
            </button>
          </>
        )}
        {mode === "incoming" && (
          <button className="primary" disabled={busy} onClick={catchStar}>
            Catch the star
          </button>
        )}
        {flight && (mode === "outgoing" || find(me)?.isHost) && (
          <Recall
            key={flight.transferId}
            start={flight.thrownAt}
            disabled={busy}
            onClick={recall}
          />
        )}
        {mode === "watching" && (
          <div className="people">
            {participants.map((p) => (
              <span key={p.id}>
                <i style={{ background: p.color }} />
                {name(p.id)}
              </span>
            ))}
          </div>
        )}
        {(mode === "watching" || mode === "outgoing") && (
          <div className="hopTrail">
            <small>
              {star.hop} {star.hop === 1 ? "pass" : "passes"} so far
            </small>
            {hops.map((hop, i) => (
              <span key={i}>
                {name(hop.fromId)} → {name(hop.toId)}
              </span>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
