import { describe, expect, it } from "vitest";

import { sendSms } from "@/server/sms/send-sms";

const SMS = { to: "+237690123456", text: "Votre code est 042719." };

describe("sendSms", () => {
  it("writes the SMS in the terminal on a developer's computer", async () => {
    const lines: string[] = [];
    await sendSms(SMS, { environment: "development", log: (line) => lines.push(line) });
    expect(lines.join("\n")).toContain("042719");
  });

  it.each(["production", "test", undefined])(
    "never writes the SMS anywhere in %s",
    async (environment) => {
      const lines: string[] = [];
      await expect(
        sendSms(SMS, { environment, log: (line) => lines.push(line) }),
      ).rejects.toThrow("No SMS provider configured");
      expect(lines).toHaveLength(0);
    },
  );
});