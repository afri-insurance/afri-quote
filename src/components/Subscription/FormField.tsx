import type { ComponentProps } from "react";

import Label from "@/components/form/Label";
import Input from "@/components/form/input/InputField";

interface FormFieldProps extends Omit<ComponentProps<typeof Input>, "error"> {
  id: string;
  label: string;
  /** Replaces the hint when there is one. */
  errorMessage?: string;
}

/** A label, its input and its hint or error, for the subscription forms. */
export function FormField({ id, label, hint, errorMessage, ...input }: FormFieldProps) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        {...input}
        id={id}
        name={id}
        error={Boolean(errorMessage)}
        hint={errorMessage ?? hint}
        aria-invalid={Boolean(errorMessage)}
      />
    </div>
  );
}
