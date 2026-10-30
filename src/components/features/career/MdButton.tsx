import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

type MdButtonVariant = "gold" | "light" | "outline";

interface MdButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: MdButtonVariant;
}

const VARIANT_CLASSES: Record<MdButtonVariant, string> = {
  /** Azione principale: piena nel colore del club (oro fuori partita), taglio a destra. */
  gold: "md-fill md-slant md-heading min-h-14 pr-10 pl-5 text-[1.625rem]",
  /** Conferma: chiara sul tema scuro e scura sul chiaro, taglio a destra. */
  light: "md-slant md-heading min-h-14 bg-(--color-text) pr-10 pl-5 text-[1.625rem] text-(--color-background)",
  /** Azione secondaria (indietro, riprova): bordo sottile, nessun taglio. */
  outline:
    "md-label min-h-12 border border-(--color-text)/16 bg-(--color-text)/4 px-6 text-base text-(--color-text) hover:bg-(--color-text)/8",
};

/** Bottone della grafica Matchday (menu, setup, riepilogo). */
export const MdButton = forwardRef<HTMLButtonElement, MdButtonProps>(function MdButton(
  { variant = "light", className, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 transition-[opacity,background-color] duration-150",
        "focus-visible:ring-2 focus-visible:ring-(--color-focus-glow) focus-visible:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-40",
        variant !== "outline" && "hover:opacity-90",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
});
