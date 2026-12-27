"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ContractAction } from "@/server/customer-space/customer-contract";

import { CancelTravelPolicyDialog } from "./CancelTravelPolicyDialog";

interface ContractActionsProps {
  /** The first one is the main button, the others go in the menu. */
  actions: ContractAction[];
  reference: string;
}

export function ContractActions({ actions, reference }: ContractActionsProps) {
  const [policyToCancel, setPolicyToCancel] = useState<string | null>(null);
  const [mainAction, ...menuActions] = actions;

  return (
    <div className="flex items-center gap-2">
      {mainAction.kind === "LINK" ? (
        <Button
          asChild
          size="lg"
          className="flex-1 bg-brand-primary text-white hover:bg-brand-primary/90"
        >
          <Link href={mainAction.href}>{mainAction.label}</Link>
        </Button>
      ) : (
        <Button
          size="lg"
          variant="destructive"
          className="flex-1"
          onClick={() => setPolicyToCancel(mainAction.externalPolicyId)}
        >
          {mainAction.label}
        </Button>
      )}

      {menuActions.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon-lg"
              aria-label={`Autres actions pour le contrat ${reference}`}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-52 border border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {menuActions.map((action) =>
              action.kind === "LINK" ? (
                <DropdownMenuItem key={action.label} asChild>
                  <Link href={action.href}>{action.label}</Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  key={action.label}
                  onSelect={() => setPolicyToCancel(action.externalPolicyId)}
                  className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400"
                >
                  {action.label}
                </DropdownMenuItem>
              ),
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {policyToCancel && (
        <CancelTravelPolicyDialog
          externalPolicyId={policyToCancel}
          onClose={() => setPolicyToCancel(null)}
        />
      )}
    </div>
  );
}
