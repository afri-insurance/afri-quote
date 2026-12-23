import { describe, expect, it } from "vitest";

import { describeError } from "@/server/travel/describe-error";

describe("describeError", () => {
  it("gives the names and codes of an error and of its causes", () => {
    const error = Object.assign(new Error("top"), {
      code: "P2010",
      meta: {
        driverAdapterError: Object.assign(new Error("driver"), {
          name: "DriverAdapterError",
          cause: { kind: "postgres", originalCode: "54000" },
        }),
      },
    });
    expect(describeError(error)).toBe("Error P2010 DriverAdapterError 54000 postgres");
  });

  it("never gives a message, which can contain customer data", () => {
    const error = Object.assign(new Error("client@example.com refused"), {
      code: "passport AB 123456",
      cause: new Error("237690000000"),
    });
    expect(describeError(error)).toBe("Error");
  });

  it("accepts anything, even an error that is its own cause", () => {
    const loop: { name: string; cause?: unknown } = { name: "Loop" };
    loop.cause = loop;
    expect(describeError(loop)).toBe("Loop");
    expect(describeError(null)).toBe("unknown error");
    expect(describeError("text")).toBe("unknown error");
  });
});
