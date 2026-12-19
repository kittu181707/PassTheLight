import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { serverTime } from "./lib/api";
export function localDate(ms: number) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "long",
  }).format(ms);
}
export function Schedule({
  disabled,
  onSchedule,
}: {
  disabled: boolean;
  onSchedule: (at: number) => void;
}) {
  const [value, set] = useState("");
  const at = new Date(value).getTime();
  const valid = Number.isFinite(at) && at >= serverTime() + 180000;
  return (
    <details className="schedule">
      <summary>
        <CalendarClock />
        Schedule for later
      </summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSchedule(at);
        }}
      >
        <label>
          Your local time · {Intl.DateTimeFormat().resolvedOptions().timeZone}
          <input
            type="datetime-local"
            required
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <small>
          {valid ? localDate(at) : "Choose at least three minutes from now."}{" "}
          Scheduling closes the circle to new guests, passes and edits. The time
          is final. Allow up to a minute for the countdown to start.
        </small>
        <button className="secondary" disabled={disabled || !valid}>
          Confirm lighting time
        </button>
      </form>
    </details>
  );
}
