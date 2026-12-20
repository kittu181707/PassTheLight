import { useLayoutEffect, useState, type ComponentType } from "react";
import { cities, MAX_PARTICIPANTS, type Snapshot } from "@ptl/shared";
import { ConfigContext } from "../lib/api";
import { useCircle } from "../lib/realtime/circle";
import type { Session } from "../lib/session";
import { localState } from "../lib/realtime/reconcile";
const config = {
  apiUrl: location.origin + "/fixture",
  eventsHttpUrl: "",
  eventsApiKey: "",
  region: "fixture",
};
const session = {
  code: "ABCD2345",
  participantId: "AAAAAAA2",
  token: "fixture",
};
export default function Layout({
  Lobby,
}: {
  Lobby: ComponentType<{ fixture: Session }>;
}) {
  const [phase, set] = useState("");
  useLayoutEffect(() => {
    function fixture() {
      const phase = location.hash.slice(1) || "stage20";
      const route = phase.startsWith("route");
      const ready = phase === "host-ready" || phase === "guest-ready";
      const ending =
        route ||
        ["lit", "countdown", "route", "generating", "ready"].includes(phase);
      const now = Date.now(),
        holding = ["holding", "memory", "after-catch"].includes(phase),
        incoming = phase === "incoming";
      const participants = Array.from(
        {
          length:
            phase === "stage2" || holding || incoming || route
              ? 2
              : phase === "stage8"
                ? 8
                : MAX_PARTICIPANTS,
        },
        (_, i) => ({
          id: "AAAAAAA" + "23456789ABCDEFGHJKLM"[i],
          name:
            holding || incoming
              ? ["Kittu", "Mom"][i]!
              : ["Holly Wintergreen", "Juniper Evergreen", "Starry Snowflake"][
                  i % 3
                ] +
                " " +
                (i + 1),
          city: route
            ? cities.find(
                (c) =>
                  c.name ===
                  (i === 0
                    ? "Guntur"
                    : phase.includes("near")
                      ? "Vijayawada"
                      : "London"),
              )!
            : cities[i % cities.length]!,
          color: ["#ffd482", "#89e9e4", "#efa8bc"][i % 3]!,
          isHost: i === (phase === "guest-ready" ? 1 : 0),
          isBot: false,
          contributed:
            ending || ready || i < 1 || (i < 8 && phase === "stage20"),
        }),
      );
      const ownerId = participants[holding ? 0 : 1]!.id;
      const data: Snapshot = {
        serverNow: now,
        circle: {
          code: session.code,
          name: "Christmas across the miles",
          status: ending ? "lit" : "gathering",
          startedAt: phase === "lobby" ? undefined : now,
          readyAt: ready ? now : undefined,
          lightAt: ending
            ? now + (phase === "countdown" ? 3000 : -6000)
            : undefined,
          isDemo: false,
          filmStatus: phase === "generating" ? "rendering" : "ready",
        },
        participants,
        ornaments: participants
          .filter((p) => p.contributed)
          .map((p) => ({
            pid: p.id,
            color: p.color,
            createdAt: now,
            text: "Merry Christmas! I wish we could all be together tonight.",
          })),
        star: incoming
          ? {
              state: "in_flight",
              ownerId,
              version: 2,
              hop: 0,
              transferId: "test",
              fromId: ownerId,
              toId: session.participantId,
              edge: "right",
              hasVoice: false,
              thrownAt: now,
            }
          : {
              state: "held",
              version: 3,
              hop: 2,
              ownerId,
              lastTransferId: phase === "after-catch" ? "test" : undefined,
            },
      };
      useCircle.setState(
        {
          snapshot: data,
          connection: "live",
          mode: localState(data.star, session.participantId),
        },
        true,
      );
      set(phase);
    }
    fixture();
    window.addEventListener("hashchange", fixture);
    return () => window.removeEventListener("hashchange", fixture);
  }, []);
  useLayoutEffect(() => {
    const q =
      phase === "memory"
        ? ".memoryButton"
        : phase.startsWith("route")
          ? ".ending .primary"
          : ["generating", "ready"].includes(phase)
            ? ".filmTicket"
            : "";
    if (q) document.querySelector<HTMLButtonElement>(q)?.click();
  }, [phase]);
  return (
    <ConfigContext.Provider value={config}>
      {phase && (
        <div className="fixture" data-fixture={phase}>
          <Lobby
            key={
              [
                "stage2",
                "stage8",
                "stage20",
                "after-catch",
                "incoming",
                "host-ready",
                "guest-ready",
                "countdown",
                "lit",
              ].includes(phase)
                ? "play"
                : phase
            }
            fixture={session}
          />
        </div>
      )}
    </ConfigContext.Provider>
  );
}
