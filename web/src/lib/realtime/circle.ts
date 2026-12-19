import { sound } from "../../engine/audio";
import { create } from "zustand";
import { Envelope, type Snapshot } from "@ptl/shared";
import {
  ApiFailure,
  request,
  recordEvent,
  useMetrics,
  type Config,
} from "../api";
import { forget, type Session } from "../session";
import { channelPath } from "./channelPath";
import { localState, reconcile } from "./reconcile";
type State = {
  pulses?: Record<string, number>;
  confirm?: (event: Envelope) => void;
  refresh?: () => Promise<void>;
  snapshot?: Snapshot;
  mode?: ReturnType<typeof localState>;
  connection: "connecting" | "live" | "offline" | "reconnecting" | "expired";
  error?: string;
};
export const useCircle = create<State>(() => ({ connection: "connecting" }));
export function enter(config: Config, session: Session) {
  const { code, participantId } = session;
  let disposed = false,
    connected = false,
    invalid = false,
    retry = 0,
    generation = 0,
    reading = false,
    again = false;
  let close: (() => void) | undefined, timer: number | undefined;
  const stop = new AbortController();
  const heard = new Set<string>();
  let buffer: Envelope[] = [];
  useCircle.setState(
    { connection: "connecting", confirm: handle, refresh },
    true,
  );
  useMetrics.setState({ log: [] });
  const set = useCircle.setState;
  let poll: number | undefined;
  function scheduleRefresh() {
    window.clearTimeout(poll);
    if (disposed || invalid) return;
    const state = useCircle.getState().snapshot;
    const waiting =
      state &&
      state.circle.startedAt === undefined &&
      state.circle.status === "gathering" &&
      state.star.ownerId !== participantId;
    // Limit fallback traffic from a full lobby. Stop fast checks on the first start signal.
    const ms = waiting
      ? Math.max(650, state.participants.length * 120) + Math.random() * 150
      : 10000;
    poll = window.setTimeout(() => {
      scheduleRefresh();
      if (!reading) void refresh();
    }, ms);
  }
  function apply(state: Snapshot) {
    const prior = useCircle.getState().snapshot;
    set({ snapshot: state, mode: localState(state.star, participantId) });
    if (
      !prior ||
      state.circle.startedAt !== prior.circle.startedAt ||
      state.participants.length !== prior.participants.length
    )
      scheduleRefresh();
  }
  function handle(e: Envelope) {
    if (disposed || invalid) return;
    const s = useCircle.getState().snapshot;
    if (!s) {
      buffer.push(e);
      return;
    }
    const result = reconcile(s, e);
    if (result.state !== s) apply(result.state);
    if (e.circle !== code) return;
    if (
      e.type === "star.thrown" &&
      e.version >= s.star.version &&
      !heard.has(e.data.transferId)
    ) {
      heard.add(e.data.transferId);
      sound.jingle();
    }
    if (e.type === "ornament.added") {
      const last = useCircle.getState().pulses ?? {};
      if ((last[e.data.pid] ?? 0) < e.at) {
        set({ pulses: { ...last, [e.data.pid]: e.at } });
        sound.play("memory");
      }
    }
    if (result.refresh) void refresh();
  }
  async function refresh() {
    if (disposed || invalid || !navigator.onLine || document.hidden) return;
    if (reading) {
      again = true;
      return;
    }
    reading = true;
    try {
      const snapshot = await request(
        config,
        "state",
        {},
        { session, signal: stop.signal },
      );
      if (disposed) return;
      const current = useCircle.getState().snapshot;
      if (
        !current ||
        (current.star.version <= snapshot.star.version &&
          (!current.circle.lightAt || !!snapshot.circle.lightAt) &&
          (!current.circle.startedAt ||
            snapshot.circle.startedAt !== undefined) &&
          !(
            current.circle.status === "lit" && snapshot.circle.status !== "lit"
          ))
      )
        apply(snapshot);
      set({
        connection: !navigator.onLine
          ? "offline"
          : connected
            ? "live"
            : "reconnecting",
        error: undefined,
      });
      const pending = buffer;
      buffer = [];
      pending.forEach(handle);
    } catch (err) {
      if (disposed) return;
      if (err instanceof ApiFailure && [401, 404].includes(err.status)) {
        invalid = true;
        window.clearTimeout(poll);
        forget(code);
        disconnect();
        set({ connection: "expired", error: err.message }, true);
      } else
        set({
          connection: navigator.onLine ? "reconnecting" : "offline",
          error: "Waiting to reconnect to your circle…",
        });
    } finally {
      reading = false;
      if (again) {
        again = false;
        void refresh();
      }
    }
  }
  function disconnect() {
    generation++;
    connected = false;
    clearTimeout(timer);
    close?.();
    close = undefined;
  }
  async function connect() {
    disconnect();
    if (disposed || invalid || !navigator.onLine) return;
    const ticket = generation;
    function lost() {
      if (ticket !== generation || disposed || invalid) return;
      disconnect();
      set({ connection: navigator.onLine ? "reconnecting" : "offline" });
      timer = window.setTimeout(
        connect,
        Math.min(30000, 1000 * 2 ** retry++) + Math.random() * 500,
      );
      void refresh();
    }
    try {
      timer = window.setTimeout(lost, 12000);
      const { events } = await import("aws-amplify/api");
      if (ticket !== generation) return;
      const live = await events.connect(channelPath(code));
      if (ticket !== generation) {
        void live.close();
        return;
      }
      close = () => {
        void live.close();
      };
      const sub = live.subscribe({
        next: (message) => {
          if (ticket !== generation) return;
          const parsed = Envelope.safeParse(message.event);
          if (!parsed.success || parsed.data.circle !== code) return;
          recordEvent(parsed.data);
          // Start is monotonic. Never hold it behind a slow or failed snapshot.
          if (
            parsed.data.type === "circle.begun" &&
            useCircle.getState().snapshot
          )
            handle(parsed.data);
          else if (!connected || reading) buffer.push(parsed.data);
          else handle(parsed.data);
        },
        error: lost,
      });
      await sub.ready;
      if (ticket !== generation) return;
      clearTimeout(timer);
      connected = true;
      retry = 0;
      void refresh();
    } catch {
      lost();
    }
  }
  function offline() {
    disconnect();
    set({ connection: "offline" });
  }
  function visible() {
    if (!document.hidden) {
      if (!connected) void connect();
      else void refresh();
    }
  }
  window.addEventListener("offline", offline);
  window.addEventListener("online", connect);
  document.addEventListener("visibilitychange", visible);
  scheduleRefresh();
  if (navigator.onLine) void connect();
  else offline();
  return () => {
    disposed = true;
    disconnect();
    stop.abort();
    window.clearTimeout(poll);
    window.removeEventListener("offline", offline);
    window.removeEventListener("online", connect);
    document.removeEventListener("visibilitychange", visible);
    set({ connection: "connecting" }, true);
  };
}
