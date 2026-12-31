import Link from "next/link";

const TABS = [
  { id: "signin", label: "Connexion", hint: "J'ai déjà un compte" },
  { id: "signup", label: "Inscription", hint: "Je n'ai pas de compte" },
] as const;

interface AuthTabsProps {
  current: (typeof TABS)[number]["id"];
  /** Page to come back to, kept when the customer changes tab. */
  callbackUrl: string;
}

/** The two ways in, at the top of the sign-in and sign-up pages. */
export function AuthTabs({ current, callbackUrl }: AuthTabsProps) {
  return (
    <nav aria-label="Connexion ou inscription" className="mb-6 grid grid-cols-2 gap-2">
      {TABS.map(({ id, label, hint }) => (
        <Link
          key={id}
          href={`/auth/${id}?callbackUrl=${encodeURIComponent(callbackUrl)}`}
          aria-current={id === current ? "page" : undefined}
          className={`rounded-lg border px-3 py-2.5 text-center ${
            id === current
              ? "border-brand-primary bg-brand-primary text-white"
              : "border-gray-300 text-gray-700 hover:border-brand-primary dark:text-gray-300"
          }`}
        >
          <span className="block text-sm font-semibold">{label}</span>
          <span className="block text-xs">{hint}</span>
        </Link>
      ))}
    </nav>
  );
}
