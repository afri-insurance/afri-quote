"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCancelTravelPolicy } from "@/hooks/use-travel-quote-session";

interface CancelTravelPolicyDialogProps {
  externalPolicyId: string;
  onClose: () => void;
}

export function CancelTravelPolicyDialog({
  externalPolicyId,
  onClose,
}: CancelTravelPolicyDialogProps) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const cancelPolicy = useCancelTravelPolicy();

  const handleConfirm = async () => {
    const cancellationReason = reason.trim();
    if (cancellationReason.length === 0) {
      toast.error("Veuillez renseigner un motif d'annulation.");
      return;
    }
    const result = await cancelPolicy.mutateAsync({
      policyId: externalPolicyId,
      cancellation_reason: cancellationReason,
    });
    if (!result.ok) {
      toast.error(result.error?.message ?? "Annulation impossible.");
      return;
    }
    onClose();
    toast.success("Demande d'annulation envoyée.");
    router.refresh();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmer l&apos;annulation</DialogTitle>
          <DialogDescription>
            Cette action enverra une demande d&apos;annulation pour la police{" "}
            <span className="font-medium text-foreground">{externalPolicyId}</span>.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <label htmlFor="cancel-reason" className="text-sm font-medium text-foreground">
            Motif d&apos;annulation
          </label>
          <textarea
            id="cancel-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Ex: Changement de projet de voyage"
            rows={4}
            className="w-full border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Fermer
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleConfirm()}
            disabled={cancelPolicy.isPending}
          >
            {cancelPolicy.isPending ? "Annulation..." : "Confirmer l'annulation"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
