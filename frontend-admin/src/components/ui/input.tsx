import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

const base =
  "w-full rounded-xl border bg-surface text-sm text-ink placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted";
const states = (invalid?: boolean) =>
  invalid
    ? "border-danger focus:border-danger focus:ring-red-100"
    : "border-line hover:border-slate-300 focus:border-brand-500 focus:ring-brand-100";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  leftIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, leftIcon, ...props },
  ref,
) {
  return (
    <div className="relative">
      {leftIcon && (
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">{leftIcon}</span>
      )}
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(base, states(invalid), "h-10 px-3.5", leftIcon && "pl-10", className)}
        {...props}
      />
    </div>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  function Textarea({ className, invalid, rows = 4, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        rows={rows}
        aria-invalid={invalid || undefined}
        className={cn(base, states(invalid), "px-3.5 py-2.5 leading-6", className)}
        {...props}
      />
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(
  function Select({ className, invalid, children, ...props }, ref) {
    return (
      <div className="relative">
        <select
          ref={ref}
          aria-invalid={invalid || undefined}
          className={cn(base, states(invalid), "h-10 appearance-none pr-9 pl-3.5", className)}
          {...props}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
      </div>
    );
  },
);

export const Checkbox = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: React.ReactNode; description?: string }>(
  function Checkbox({ label, description, className, id, ...props }, ref) {
    const inputId = id ?? props.name;
    return (
      <label htmlFor={inputId} className={cn("flex cursor-pointer items-start gap-3", props.disabled && "cursor-not-allowed opacity-60", className)}>
        <input
          ref={ref}
          id={inputId}
          type="checkbox"
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-line accent-brand-500"
          {...props}
        />
        <span className="text-sm">
          <span className="text-ink">{label}</span>
          {description && <span className="mt-0.5 block text-muted">{description}</span>}
        </span>
      </label>
    );
  },
);

export const Radio = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: React.ReactNode }>(
  function Radio({ label, className, ...props }, ref) {
    return (
      <label className={cn("flex cursor-pointer items-center gap-3 text-sm", className)}>
        <input ref={ref} type="radio" className="h-4 w-4 accent-brand-500" {...props} />
        <span>{label}</span>
      </label>
    );
  },
);
