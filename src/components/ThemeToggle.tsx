import { Moon, Sun } from "lucide-react";
import { appearance, useAppearance } from "@/lib/appearance";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { mode } = useAppearance();
  const dark = mode === "dark";

  return (
    <button
      onClick={() => appearance.toggleMode()}
      aria-label="Toggle theme"
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-foreground/70 transition hover:text-foreground hover:bg-surface-hover ${className}`}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
