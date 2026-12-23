import { useTranslation } from "react-i18next";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { useThemeStore } from "@/stores/themeStore";
import {
  LANDING_CHIP_ACTIVE,
  LANDING_CHIP_IDLE,
  LANDING_FOCUS,
} from "../lib/publicStyles";

interface ThemeControlProps {
  readonly className?: string;
}

const THEME_CHOICES = [
  { theme: "light", labelKey: "settings.light" },
  { theme: "dark", labelKey: "settings.dark" },
] as const;

/** Desktop navbar control: Sun in light, Moon in dark, as the app header shows it. */
export function ThemeIconToggle({ className }: ThemeControlProps) {
  const { t } = useTranslation();
  const theme = useThemeStore((state) => state.theme);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);
  const Icon = theme === "light" ? Sun : Moon;

  return (
    <button
      type="button"
      data-testid="landing-theme-toggle"
      onClick={toggleTheme}
      aria-label={
        theme === "light"
          ? t("settings.switchToDark")
          : t("settings.switchToLight")
      }
      className={cn(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[hsl(var(--landing-ink-secondary))] hover:bg-accent hover:text-foreground",
        LANDING_FOCUS,
        className,
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

/** Mobile menu control: Light and Dark chips, the active one marked by the shared chip ring. */
export function ThemeChoiceGroup({ className }: ThemeControlProps) {
  const { t } = useTranslation();
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);

  return (
    <div
      role="group"
      aria-label={t("settings.theme")}
      data-testid="landing-theme-choice"
      className={cn("flex gap-2", className)}
    >
      {THEME_CHOICES.map(({ theme: choice, labelKey }) => (
        <button
          key={choice}
          type="button"
          aria-pressed={theme === choice}
          onClick={() => setTheme(choice)}
          className={cn(
            "min-h-11 min-w-11 rounded-lg px-4 text-[15px]",
            LANDING_FOCUS,
            theme === choice ? LANDING_CHIP_ACTIVE : LANDING_CHIP_IDLE,
          )}
        >
          {t(labelKey)}
        </button>
      ))}
    </div>
  );
}
