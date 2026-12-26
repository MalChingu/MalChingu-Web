// Suites: sync
import { describe, expect, it } from "vitest";
import { insist, isConnectionError } from "./insist";

/** A server that isn't reachable the first `times` times. */
const away = (times: number, message = "TypeError: Failed to fetch") => {
  let asked = 0;
  return { asked: () => asked, ask: async () => (++asked <= times ? { data: null, error: { message } } : { data: asked, error: null }) };
};

describe("insist", () => {
  it("asks again until the connection is back", async () => {
    const server = away(2);
    expect(await insist(server.ask, [0, 0, 0])).toEqual({ data: 3, error: null });
  });

  it("gives up in the end, and says why", async () => {
    const server = away(9);
    expect((await insist(server.ask, [0, 0, 0])).error).toEqual({ message: "TypeError: Failed to fetch" });
    expect(server.asked()).toBe(4);
  });

  it("asks once when the server answered, whatever it said", async () => {
    const server = away(9, "new row violates row-level security policy");
    await insist(server.ask, [0, 0, 0]);
    expect(server.asked()).toBe(1);
  });

  it("knows how each browser says there's no connection", () => {
    for (const message of ["TypeError: Failed to fetch", "TypeError: Load failed", "TypeError: NetworkError when attempting to fetch resource.", "The network connection was lost."]) {
      expect(isConnectionError({ message }), message).toBe(true);
    }
    for (const error of [null, undefined, {}, { message: "JWT expired" }]) expect(isConnectionError(error)).toBe(false);
  });
});
