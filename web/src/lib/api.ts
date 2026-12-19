import { createContext } from "react";
import { create } from "zustand";
import { z } from "zod";
import {
  routes,
  ApiError,
  Id,
  type RequestBody,
  type ResponseBody,
  type Operation,
  type Envelope,
} from "@ptl/shared";
import type { Session } from "./session";
const shape = z.object({
  apiUrl: z.url().startsWith("https://"),
  eventsHttpUrl: z.url().startsWith("https://"),
  eventsApiKey: z.string().min(1),
  region: z.string().min(1),
});
export type Config = z.infer<typeof shape>;
export const ConfigContext = createContext<Config | null>(null);
export const preview =
  import.meta.env.DEV && import.meta.env.VITE_CONNECT_AWS !== "true";
export async function loadConfig() {
  if (preview) return null;
  const res = await fetch("/config.json", {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Error("Configuration unavailable");
  return shape.parse(await res.json());
}
export class Clock {
  private samples: number[] = [];
  record(sent: number, received: number, server: number) {
    this.samples = [...this.samples.slice(-4), server - (sent + received) / 2];
  }
  get offset() {
    const a = [...this.samples].sort((a, b) => a - b);
    return a.length
      ? (a[Math.floor((a.length - 1) / 2)]! + a[Math.floor(a.length / 2)]!) / 2
      : 0;
  }
}
const clock = new Clock();
export const serverTime = () => Date.now() + clock.offset;
type LogEntry = {
  type: Envelope["type"];
  version?: number;
  latency: number;
  time: number;
};
export const useMetrics = create<{ log: LogEntry[]; times: number[] }>(() => ({
  log: [],
  times: [],
}));
export function recordEvent(e: Envelope) {
  const time = serverTime();
  useMetrics.setState((s) => ({
    log: [
      {
        type: e.type,
        time,
        latency: Math.round(time - e.at),
        version: "version" in e ? e.version : undefined,
      },
      ...s.log,
    ].slice(0, 20),
  }));
}
const messages: Record<string, string> = {
  invalid_light_time:
    "Pick a time at least three minutes ahead and before your circle expires (seven days after creation).",
  scheduler_unavailable:
    "Scheduling is unavailable. Try again or light the tree now.",
  circle_not_ready: "Everyone must hold the star before lighting.",
  circle_full: "All eight places are taken.",
  circle_unavailable: "That circle has expired or the code is incorrect.",
  circle_already_lit: "This circle has already lit its tree.",
  invalid_session: "Please rejoin with your invitation.",
  circle_busy: "The circle is busy. Please try again.",
};
export class ApiFailure extends Error {
  constructor(
    public status: number,
    code: string,
  ) {
    super(
      messages[code] ??
        (status === 429 || status === 503
          ? "The circle is busy. Please try again."
          : "Unable to reach your circle. Please try again."),
    );
  }
}
export async function request<K extends Operation>(
  config: Config,
  op: K,
  body: RequestBody<K>,
  options: { session?: Session; code?: string; signal?: AbortSignal } = {},
): Promise<ResponseBody<K>> {
  const input = routes[op][0].parse(body);
  const path =
    op === "time" || op === "demo"
      ? "/" + op
      : op === "create"
        ? "/circles"
        : "/circles/" +
          Id.parse(options.session?.code ?? options.code) +
          "/" +
          op;
  const get = ["time", "state", "journey", "film"].includes(op);
  const start = Date.now();
  const send = () =>
    fetch(config.apiUrl + path, {
      method: get ? "GET" : "POST",
      body: get ? undefined : JSON.stringify(input),
      headers: {
        ...(!get ? { "Content-Type": "application/json" } : {}),
        ...(options.session
          ? { Authorization: "Bearer " + options.session.token }
          : {}),
      },
      signal:
        options.signal && typeof AbortSignal.any === "function"
          ? AbortSignal.any([options.signal, AbortSignal.timeout(12000)])
          : AbortSignal.timeout(12000),
    });
  let response = await send();
  for (
    let i = 0;
    i < 3 &&
    (get || op === "begin" || op === "catch") &&
    [429, 503].includes(response.status);
    i++
  ) {
    await new Promise((resolve) =>
      setTimeout(resolve, 180 * 2 ** i + Math.random() * 240),
    );
    response = await send();
  }
  const end = Date.now();
  useMetrics.setState((s) => ({
    times: [end - start, ...s.times].slice(0, 5),
  }));
  const json = await response.json();
  if (!response.ok) {
    const error = ApiError.safeParse(json);
    throw new ApiFailure(response.status, error.data?.error.code ?? "unknown");
  }
  const result = routes[op][1].parse(json);
  clock.record(start, end, result.serverNow);
  return result as ResponseBody<K>;
}
