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
  /** Tells screen readers which contract the menu is about. */
  contractName: string;
}

export function ContractActions({ actions, contractName }: ContractActionsProps) {
  const [policyToCancel, setPolicyToCancel] = useState<string | null>(null);
  const [mainAction, ...menuActions] = actions;

  return (
    <div className="flex items-center gap-2">
      {mainAction.kind === "LINK" ? (
        <Button asChild variant="outline" className="md:w-28">
          <Link href={mainAction.href}>{mainAction.label}</Link>
        </Button>
      ) : (
        <Button
          variant="destructive"
          className="md:w-28"
          onClick={() => setPolicyToCancel(mainAction.externalPolicyId)}
        >
          {mainAction.label}
        </Button>
      )}

      {menuActions.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Autres actions pour ${contractName}`}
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
