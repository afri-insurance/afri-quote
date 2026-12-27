import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import { authOptions } from "@/auth";
import { ContractList } from "@/components/CustomerSpace/ContractList";
import { prisma } from "@/lib/prisma";
import { CONTRACT_SOURCES } from "@/server/customer-space/contract-sources";
import { loadCustomerContracts } from "@/server/customer-space/customer-contract";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect("/");
  }

  const [user, contracts] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { firstName: true },
    }),
    loadCustomerContracts(session.user.id, CONTRACT_SOURCES),
  ]);

  const displayName =
    user?.firstName ??
    session.user.name ??
    session.user.email?.split("@")[0] ??
    "utilisateur";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">
          Bonjour,&nbsp;
          <span className="text-orange-500">{displayName}</span>
        </h1>
        <p className="mt-1 text-sm dark:text-slate-100">
          Retrouvez ici tous vos contrats et souscriptions Afri Insurance.
        </p>
      </div>

      <ContractList contracts={contracts} />
    </div>
  );
}
