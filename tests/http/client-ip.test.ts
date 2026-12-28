import { describe, expect, it } from "vitest";

import { readClientIp } from "@/lib/http/client-ip";

describe("readClientIp", () => {
  it.each([
    ["the address given by the platform", { "x-real-ip": "102.244.1.2" }, "102.244.1.2"],
    ["the first forwarded address", { "x-forwarded-for": "102.244.1.2, 10.0.0.1" }, "102.244.1.2"],
    ["an IPv6 address", { "x-forwarded-for": "2c0f:f248::1" }, "2c0f:f248::1"],
    ["nothing when there is none", {}, null],
    ["nothing for a text that is not an address", { "x-real-ip": "<script>" }, null],
  ])("reads %s", (_label, headers, expected) => {
    expect(readClientIp(new Headers(headers as Record<string, string>))).toBe(expected);
  });
});
