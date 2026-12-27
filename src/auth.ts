import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import { prisma } from "@/lib/prisma";

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Mot de passe", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email ou mot de passe incorrect");
        }

        // Les nouveaux comptes sont enregistrés en minuscules, certains anciens non.
        const typedEmail = credentials.email.trim();
        const user =
          (await prisma.user.findUnique({ where: { email: typedEmail } })) ??
          (await prisma.user.findUnique({ where: { email: typedEmail.toLowerCase() } }));

        if (!user) {
          throw new Error("Email ou mot de passe incorrect");
        }

        // Compte fantôme : créé lors d'un achat, sans mot de passe défini
        if (!user.passwordHash || user.isGuest) {
          throw new Error("COMPTE_FANTOME");
        }

        const isValid = await bcrypt.compare(
          credentials.password,
          user.passwordHash,
        );

        if (!isValid) {
          throw new Error("Email ou mot de passe incorrect");
        }

        return user;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      // Premier passage : user est défini (connexion initiale)
      if (user) {
        token.id = user.id;
        token.isGuest = (user as { isGuest?: boolean }).isGuest ?? true;
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.isGuest = token.isGuest as boolean;
      }
      return session;
    },
  },
  pages: {
    signIn: "/auth/signin",
    error: "/auth/signin",
  },
};
