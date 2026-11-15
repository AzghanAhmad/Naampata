import { cn } from "@/lib/cn";

interface FieldProps {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  /** Keep the hint visible under an error (for example the correct phone format). */
  hintWithError?: boolean;
  count?: { value: number; max: number };
  className?: string;
  children: React.ReactNode;
}

/** Spec rule: fields with a maximum show a live counter; over-length is prevented by maxLength, never shown as an error. */
export function Field({ label, htmlFor, error, hint, required, hintWithError, count, className, children }: FieldProps) {
  const describedBy = htmlFor ? `${htmlFor}-desc` : undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-label">
          {label}
          {required && <span className="ml-0.5 text-brand-600" aria-hidden>*</span>}
        </label>
        {count && (
          <span className={cn("text-caption tabular-nums", count.value >= count.max && "text-brand-700")}>
            {count.value.toLocaleString()}/{count.max.toLocaleString()}
          </span>
        )}
      </div>
      {children}
      {error && (
        <p id={describedBy} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
      {hint && (!error || hintWithError) && <p className="text-caption">{hint}</p>}
    </div>
  );
}
