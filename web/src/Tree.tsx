import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { Snapshot } from "@ptl/shared";
import { spots } from "@ptl/shared";
import { paintFirPlate } from "./firPlate";
import { sound } from "./engine/audio";
import { serverTime } from "./lib/api";
import { StarCanvas } from "./StarCanvas";
import type { StarEngine } from "./engine/StarEngine";
import { useCircle } from "./lib/realtime/circle";

export function useLighting(at?: number) {
  const [seconds, setSeconds] = useState(() =>
    at ? Math.max(0, Math.ceil((at - serverTime()) / 1000)) : -1,
  );
  const [delta, setDelta] = useState<number>();
  useEffect(() => {
    if (!at) {
      setSeconds(-1);
      setDelta(undefined);
      return;
    }
    let wait = 0;
    let frame = 0,
      last = -1;
    let target = performance.now() + at - serverTime();
    function tick() {
      const diff = target - performance.now();
      const remaining = Math.max(0, Math.ceil(diff / 1000));
      if (remaining !== last) {
        setSeconds(remaining);
        if (remaining > 0 && remaining <= 3) sound.play("touch");
        if (!remaining) {
          setDelta(Math.round(-diff));
          if (diff > -1300) {
            sound.play("finale");
            navigator.vibrate?.([45, 50, 90]);
          }
        }
        last = remaining;
      }
      if (remaining > 10) target = performance.now() + at! - serverTime();
      if (remaining > 10)
        wait = window.setTimeout(tick, Math.min(10000, diff - 9000));
      else if (remaining) frame = requestAnimationFrame(tick);
    }
    tick();
    const resume = () => {
      target = performance.now() + at - serverTime();
      clearTimeout(wait);
      cancelAnimationFrame(frame);
      tick();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      clearTimeout(wait);
      cancelAnimationFrame(frame);
    };
  }, [at]);
  return { seconds, delta };
}

export function Fir({
  data,
  lit,
  passive = false,
}: {
  data?: Snapshot;
  lit: boolean;
  passive?: boolean;
}) {
  const pulses = useCircle((s) => s.pulses);
  const base = useRef<HTMLCanvasElement>(null),
    bulbs = useRef<HTMLCanvasElement>(null);
  const anchor = useRef<HTMLDivElement>(null),
    controller = useRef<StarEngine | null>(null);
  const [engine, ready] = useState<StarEngine>();
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState("");
  const person = data?.participants.find((p) => p.id === selected);
  const ornament = data?.ornaments.find((o) => o.pid === selected);
  const [retry, setRetry] = useState(false);
  const countdown =
    !!data?.circle.lightAt &&
    !lit &&
    data.circle.lightAt - serverTime() < 10000;
  useEffect(() => {
    if (countdown) dialog.current?.close();
  }, [countdown]);
  useEffect(() => paintFirPlate(base.current!, bulbs.current!), []);
  useEffect(() => {
    engine?.setTier(data?.ornaments.length ?? 6);
    if (lit) engine?.illuminate();
  }, [engine, lit, data?.ornaments.length]);
  return (
    <div
      className={"fir" + (lit ? " lit" : "")}
      style={
        {
          "--elapsed":
            -(data?.circle.lightAt
              ? Math.max(0, serverTime() - data.circle.lightAt)
              : 0) + "ms",
        } as React.CSSProperties
      }
    >
      <canvas aria-hidden ref={base} />
      <canvas aria-hidden className="bulbs" ref={bulbs} />
      {lit && (
        <div className="constellationDust" aria-hidden>
          {Array.from({ length: 54 }, (_, i) => (
            <i
              key={i}
              style={{
                left: 7 + ((i * 37) % 87) + "%",
                top: 18 + ((i * 43) % 79) + "%",
                animationDelay: (i % 13) * 0.14 + "s",
                animationDuration: 2 + (i % 7) * 0.43 + "s",
              }}
            />
          ))}
        </div>
      )}
      {!data && !passive && (
        <StarCanvas anchor={anchor} controller={controller} onReady={ready} />
      )}
      <div ref={anchor} className="topper" aria-hidden>
        {!data && "★"}
      </div>
      {!data &&
        spots.map(([x, y], i) => (
          <span
            key={i}
            className="treeGem"
            style={{
              left: x + "%",
              top: y + "%",
              color: ["#ec6372", "#f3cc76", "#50cdcd"][i % 3],
            }}
          >
            <i className="bauble" />
          </span>
        ))}
      {data &&
        data.ornaments
          .slice()
          .sort((a, b) => a.createdAt - b.createdAt)
          .map((item, i) => {
            const [x, y] = spots[i]!;
            const p = data.participants.find((p) => p.id === item.pid);
            return (
              <span
                key={item.pid + "-" + pulses?.[item.pid]}
                className="treeGem filled"
                style={{
                  left: x + "%",
                  top: y + "%",
                  color: p?.color ?? item.color,
                }}
              >
                <i className="bauble">
                  {item.photoUrl ? (
                    <img alt="" src={item.photoUrl} />
                  ) : (
                    p?.name[0]
                  )}
                </i>
              </span>
            );
          })}
      {data && !countdown && data.ornaments.length > 0 && (
        <button
          className="browseGems"
          aria-label="Explore ornaments"
          onClick={(e) => {
            const rect = base.current!.getBoundingClientRect();
            const x = ((e.clientX - rect.left) * 100) / rect.width,
              y = ((e.clientY - rect.top) * 100) / rect.height;
            const dist = (i: number) =>
              Math.hypot(spots[i]![0] - x, spots[i]![1] - y);
            const items = data.ornaments
              .slice()
              .sort((a, b) => a.createdAt - b.createdAt);
            const closest = items.reduce(
              (best, _, i) => (dist(i) < dist(best) ? i : best),
              0,
            );
            setRetry(false);
            select(items[e.detail ? closest : 0]!.pid);
            sound.play("memory");
            dialog.current?.showModal();
          }}
        />
      )}
      <dialog
        className="panel memory displayMemory"
        aria-label="Circle memory"
        ref={dialog}
        onClose={() => select("")}
      >
        <button
          className="close"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        {person && ornament && (
          <>
            <i className="bauble" style={{ color: ornament.color }} />
            <select
              aria-label="Choose ornament"
              value={selected}
              onChange={(e) => {
                setRetry(false);
                select(e.target.value);
              }}
            >
              {data?.participants
                .filter((p) => data.ornaments.some((o) => o.pid === p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
            <small>
              {person.city.name}, {person.city.country}
            </small>
            {ornament.photoUrl && (
              <img
                className="keepsake"
                alt={"Photo shared by " + person.name}
                src={ornament.photoUrl}
                onError={() => setRetry(true)}
              />
            )}
            {ornament.text && <blockquote>“{ornament.text}”</blockquote>}
            {ornament.voiceUrl && (
              <audio
                aria-label="Voice wish"
                controls
                src={ornament.voiceUrl}
                onPlay={() => sound.duck(true)}
                onPause={() => sound.duck(false)}
                onEnded={() => sound.duck(false)}
                onError={() => {
                  sound.duck(false);
                  setRetry(true);
                }}
              />
            )}
            {!ornament.text && !ornament.photoUrl && !ornament.voiceUrl && (
              <p>Held the light in {person.city.name}.</p>
            )}
            {retry && (
              <button
                onClick={() => {
                  setRetry(false);
                  void useCircle.getState().refresh?.();
                }}
              >
                Refresh media
              </button>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}
