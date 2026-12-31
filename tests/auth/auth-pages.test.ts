import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const query = vi.hoisted(() => ({ value: "" }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(query.value),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("next-auth/react", () => ({ signIn: vi.fn() }));
vi.mock("@/actions/password-reset.actions", () => ({}));
vi.mock("@/actions/sign-up.actions", () => ({}));

import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";
import SignInForm from "@/components/auth/SignInForm";
import SignUpForm from "@/components/auth/SignUpForm";

const BACK = "callbackUrl=%2Fhemle%3Fe%3Ddevis";
const show = (page: ComponentType, search = BACK) => {
  query.value = search;
  return renderToStaticMarkup(createElement(page));
};

describe("account pages", () => {
  beforeEach(() => {
    query.value = "";
  });

  it.each([
    ["sign-in", SignInForm, "signin"],
    ["sign-up", SignUpForm, "signup"],
  ])("offers both ways in on the %s page, and keeps the page to come back to", (_name, page, id) => {
    const html = show(page);
    expect(html).toContain("J&#x27;ai déjà un compte");
    expect(html).toContain("Je n&#x27;ai pas de compte");
    expect(html).toContain(`href="/auth/signin?${BACK}"`);
    expect(html).toContain(`href="/auth/signup?${BACK}"`);
    expect(html.match(/<a[^>]*aria-current="page"[^>]*>/)?.[0]).toContain(`/auth/${id}?`);
  });

  it("asks for a password only to sign in, with a link when it is forgotten", () => {
    expect(show(SignInForm)).toContain(`href="/auth/forgot-password?${BACK}"`);
    expect(show(SignUpForm)).not.toContain('type="password"');
  });

  it("says that the customer comes back, only when there is a page to come back to", () => {
    expect(show(SignUpForm)).toContain("là où vous en étiez");
    expect(show(SignUpForm, "")).not.toContain("là où vous en étiez");
  });

  it("goes back from the forgotten password to the sign-in page", () => {
    expect(show(ForgotPasswordForm)).toContain(`href="/auth/signin?${BACK}"`);
  });

  it("asks for the password twice, and names what the customer is doing", () => {
    const reset = show(ResetPasswordForm, `token=T&${BACK}`);
    const signUp = show(ResetPasswordForm, `token=T&signup=1&${BACK}`);
    expect(reset.match(/type="password"/g)).toHaveLength(2);
    expect(reset).toContain("Choisir mon mot de passe");
    expect(signUp).toContain("Créer mon compte");
  });

  it.each([
    ["", "forgot-password"],
    ["signup=1&", "signup"],
  ])("offers the right new request for an incomplete link (%s)", (kind, page) => {
    expect(show(ResetPasswordForm, kind + BACK)).toContain(`href="/auth/${page}?${BACK}"`);
  });
});
