import type { Ref } from "react";

import { TRAP_FIELD } from "@/lib/claims/bot-check";

/**
 * Trap for robots. Off the screen, skipped by the keyboard, by screen readers
 * and by the browser's autofill: a customer never fills it in.
 */
export function TrapField({ ref }: { ref?: Ref<HTMLInputElement> }) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] top-0 h-px w-px overflow-hidden">
      <label htmlFor="claims-website">Site web (ne pas remplir)</label>
      <input
        ref={ref}
        id="claims-website"
        name={TRAP_FIELD}
        type="text"
        tabIndex={-1}
        autoComplete="off"
      />
    </div>
  );
}
