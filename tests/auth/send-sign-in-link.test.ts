import { describe, expect, it } from "vitest";

import {
  sendSignInLink,
  type SignInEmail,
} from "@/server/auth/send-sign-in-link";

const REQUEST = {
  email: "client@exemple.com",
  url: "http://localhost:3000/api/auth/callback/email?token=secret-token",
};

function createFakeDependencies(environment: string | undefined) {
  const logs: string[] = [];
  const sentEmails: SignInEmail[] = [];

  return {
    logs,
    sentEmails,
    dependencies: {
      environment,
      log: (message: string) => {
        logs.push(message);
      },
      sendMail: async (email: SignInEmail) => {
        sentEmails.push(email);
      },
    },
  };
}

describe("sendSignInLink", () => {
  it("writes the link in the terminal on a developer's computer", async () => {
    const fake = createFakeDependencies("development");

    await sendSignInLink(REQUEST, fake.dependencies);

    expect(fake.logs.join("\n")).toContain(REQUEST.url);
    expect(fake.sentEmails).toHaveLength(0);
  });

  it.each(["production", "test", undefined])(
    "sends a real email and never logs the link when NODE_ENV is %s",
    async (environment) => {
      const fake = createFakeDependencies(environment);

      await sendSignInLink(REQUEST, fake.dependencies);

      expect(fake.logs).toHaveLength(0);
      expect(fake.sentEmails).toHaveLength(1);
      expect(fake.sentEmails[0]?.to).toBe(REQUEST.email);
      expect(fake.sentEmails[0]?.text).toContain(REQUEST.url);
    },
  );
});