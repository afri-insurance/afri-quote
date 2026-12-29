"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { requestSignUpAction } from "@/actions/sign-up.actions";
import { Button } from "@/components/ui/button";
import { getSafeCallbackUrl } from "@/lib/auth/safe-callback-url";

interface SignUpFields {
  email: string;
}

/** First step of the sign-up: the customer receives a link by email. */
export default function SignUpForm() {
  const callbackUrl = getSafeCallbackUrl(useSearchParams().get("callbackUrl"));
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpFields>({ defaultValues: { email: "" } });

  const onSubmit = async ({ email }: SignUpFields) => {
    setServerError(null);
    try {
      const result = await requestSignUpAction(email, callbackUrl);
      if (!result.ok) {
        setServerError(result.error?.message ?? "Une erreur est survenue.");
        return;
      }
      setSentTo(email.trim());
    } catch {
      setServerError("Une erreur est survenue. Vérifiez votre connexion et réessayez.");
    }
  };

  return (
    <div className="flex flex-col flex-1 lg:w-1/2 w-full">
      <div className="flex flex-col justify-center flex-1 w-full max-w-md mx-auto px-6">
        <h1 className="mb-2 font-semibold text-gray-800 dark:text-white text-title-sm sm:text-title-md">
          Créer un compte
        </h1>

        {sentTo ? (
          <div
            role="status"
            className="rounded-xl bg-green-50 border border-green-200 dark:bg-green-900/20 dark:border-green-800 p-6 text-sm text-gray-600 dark:text-gray-300"
          >
            <p>
              Un email a été envoyé à{" "}
              <strong className="break-all text-gray-800 dark:text-white">{sentTo}</strong>.
              Cliquez sur le lien qu&apos;il contient pour continuer. Il est valable 1 heure.
            </p>
            <p className="mt-2 text-gray-500 dark:text-gray-400">Vérifiez aussi vos spams.</p>
          </div>
        ) : (
          <>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
              Renseignez votre adresse email. Vous recevrez un lien pour la confirmer et
              choisir votre mot de passe.
            </p>

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Adresse email <span className="text-red-500">*</span>
                </label>
                <input
                  id="email"
                  type="email"
                  placeholder="vous@exemple.com"
                  autoComplete="email"
                  className={`w-full rounded-lg border px-4 py-2.5 text-sm outline-none transition-colors bg-white dark:bg-gray-800 dark:text-white placeholder:text-gray-400
                    ${
                      errors.email
                        ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                        : "border-gray-300 dark:border-gray-600 focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
                    }`}
                  {...register("email", {
                    required: "L'email est requis",
                    pattern: {
                      value: /^\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*$/,
                      message: "Adresse email invalide",
                    },
                  })}
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>
                )}
              </div>

              {serverError && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-50 border border-red-200 dark:bg-red-900/20 dark:border-red-800 p-3 text-sm text-red-600 dark:text-red-400"
                >
                  {serverError}
                </p>
              )}

              <Button type="submit" className="w-full" size="sm" disabled={isSubmitting}>
                {isSubmitting ? "Envoi en cours…" : "Recevoir le lien"}
              </Button>
            </form>
          </>
        )}

        <p className="mt-6 text-center text-sm text-gray-500 dark:text-gray-400">
          Vous avez déjà un compte ?{" "}
          <Link
            href={`/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`}
            className="font-medium text-brand-500 hover:text-brand-600 underline underline-offset-2"
          >
            Se connecter
          </Link>
        </p>
      </div>
    </div>
  );
}
