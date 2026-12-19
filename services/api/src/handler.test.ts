import { it, expect } from "vitest";
import { handler } from "./handler";
it("returns the P0 health response", async () => {
  expect(await handler({} as never, {} as never, () => {})).toEqual({
    ok: true,
  });
});
