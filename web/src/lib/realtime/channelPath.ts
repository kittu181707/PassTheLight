import { Id } from "@ptl/shared";
export function channelPath(code: string) {
  return "/circle/" + (code === "DEBUGROOM" ? code : Id.parse(code));
}
