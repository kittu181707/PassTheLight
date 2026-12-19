import { useEffect, useState } from "react";
import type { Snapshot } from "@ptl/shared";
import { getCast, type Session } from "./lib/session";
import { request, type Config } from "./lib/api";
import { useCircle } from "./lib/realtime/circle";
import { nextRecipient } from "./handoff";
const wishes: Record<string, string> = {
  Amma: "The kitchen smells of cardamom. I saved you the first slice of cake.",
  Priya: "Here’s to the late-night calls that make the distance disappear.",
  Arjun: "London is glittering tonight. I wish we could walk home together.",
};
export function useCast(data: Snapshot, config: Config, session: Session) {
  const [message, setMessage] = useState("");
  const [attempt, retry] = useState(0);
  const { star, circle, participants } = data;
  const { refresh, connection } = useCircle();
  const host = participants.find((p) => p.isHost);
  const target = star.state === "held" ? star.ownerId : star.toId;
  const person = participants.find(
    (p) =>
      p.isBot &&
      (p.id === target || (target === "ANY" && p.id !== star.ownerId)),
  );
  const bot =
    person && circle.isDemo && host?.id === session.participantId
      ? getCast(circle.code).find((s) => s.participantId === person.id)
      : undefined;
  const ready = !!circle.readyAt;
  const next = ready ? host?.id : nextRecipient(participants, target);
  const saved = !!data.ornaments.find((o) => o.pid === target && o.text);
  useEffect(() => {
    setMessage("");
    if (
      !bot ||
      !person ||
      circle.status === "lit" ||
      connection === "offline" ||
      !next
    )
      return;
    let active = true;
    const controller = new AbortController();
    const options = { session: bot, signal: controller.signal };
    async function act() {
      if (
        !person ||
        !next ||
        useCircle.getState().snapshot?.star.version !== star.version
      )
        return;
      try {
        if (star.state === "in_flight")
          await request(
            config,
            "catch",
            { transferId: star.transferId },
            options,
          );
        else {
          if (!saved)
            await request(
              config,
              "ornaments",
              { text: wishes[person.name], color: person.color },
              options,
            );
          if (!active) return;
          await request(
            config,
            "throw",
            { to: next, edge: "right", spin: -1.3 },
            options,
          );
        }
        if (
          active &&
          useCircle.getState().snapshot?.star.version === star.version
        )
          await refresh?.();
      } catch {
        if (!active) return;
        await refresh?.();
        if (active) setMessage("The guided pass paused.");
      }
    }
    const timer = window.setTimeout(
      act,
      star.state === "held" ? 2200 : 2600 + Math.random() * 1250,
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    bot,
    person?.id,
    config,
    connection,
    star.version,
    circle.status,
    next,
    attempt,
    refresh,
  ]);
  return {
    message,
    retry: () => retry((n) => n + 1),
    missing:
      circle.isDemo &&
      host?.id === session.participantId &&
      !getCast(circle.code).length,
  };
}
