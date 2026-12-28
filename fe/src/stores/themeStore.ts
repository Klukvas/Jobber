import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Also read by the first-paint script `public/theme-init.js`. */
export const THEME_STORAGE_KEY = 'jobber-theme';

type Theme = 'light' | 'dark';

/**
 * Page background per theme (`--background` in the public-themes contract), used
 * for the mobile browser bar. `public/theme-init.js` repeats these two values.
 */
export const THEME_COLOR: Readonly<Record<Theme, string>> = {
  light: '#fcfcfc',
  dark: '#0e121b',
};

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: 'light',
      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((state) => ({ theme: state.theme === 'light' ? 'dark' : 'light' })),
    }),
    {
      name: THEME_STORAGE_KEY,
    }
  )
);

function syncThemeColorMeta(theme: Theme) {
  if (typeof document === 'undefined') return;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLOR[theme]);
}

useThemeStore.subscribe((state, previous) => {
  if (state.theme !== previous.theme) syncThemeColorMeta(state.theme);
});
