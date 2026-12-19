import type { Participant } from "@ptl/shared";
export const opposite = {
  left: "right",
  right: "left",
  top: "bottom",
  bottom: "top",
} as const;
export function nextRecipient(people: Participant[], me: string) {
  const index = people.findIndex((p) => p.id === me);
  const others = [...people.slice(index + 1), ...people.slice(0, index)].filter(
    (p) => p.id !== me,
  );
  return (others.find((p) => !p.contributed) ?? others[0])?.id ?? "ANY";
}
export function secondsToRecall(start: number, now: number) {
  return Math.max(0, Math.ceil((start + 60000 - now) / 1000));
}
