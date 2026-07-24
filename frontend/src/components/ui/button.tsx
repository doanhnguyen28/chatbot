import { ButtonHTMLAttributes } from "react";

type Variant = "default" | "outline" | "ghost";

const styles: Record<Variant, string> = {
  default: "bg-brand text-brand-fg hover:bg-brand-dark",
  outline: "border border-line bg-surface hover:bg-brand-soft",
  ghost: "hover:bg-brand-soft",
};

export function Button({
  variant = "default",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50 disabled:pointer-events-none ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
