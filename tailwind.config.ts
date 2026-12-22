import type { Config } from 'tailwindcss';

/**
 * Tokens visuales "Taller Urbano Neo-Pop" (RC-01, RC-02, RC-06).
 * Los valores RGB viven centralizados como variables CSS en src/assets/css/main.css
 * para soportar Modo Claro (predeterminado) y Modo Oscuro sin negros puros.
 */

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{vue,ts}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Outfit Variable"', 'Outfit', 'system-ui', 'sans-serif'],
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        surface: {
          DEFAULT: 'rgb(var(--color-surface) / <alpha-value>)',
          elevated: 'rgb(var(--color-surface-elevated) / <alpha-value>)',
          input: 'rgb(var(--color-surface-input) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--color-ink) / <alpha-value>)',
          muted: 'rgb(var(--color-ink-muted) / <alpha-value>)',
        },
        border: {
          subtle: 'rgb(var(--color-border) / <alpha-value>)',
        },
        scrim: 'rgb(var(--color-scrim) / <alpha-value>)',
        brand: {
          primary: 'rgb(var(--color-brand-primary) / <alpha-value>)',
          'primary-ink': 'rgb(var(--color-brand-primary-ink) / <alpha-value>)',
          cta: 'rgb(var(--color-brand-cta) / <alpha-value>)',
          'cta-ink': 'rgb(var(--color-brand-cta-ink) / <alpha-value>)',
          accent: 'rgb(var(--color-brand-accent) / <alpha-value>)',
        },
        status: {
          ok: 'rgb(var(--color-status-ok) / <alpha-value>)',
          warn: 'rgb(var(--color-status-warn) / <alpha-value>)',
          danger: 'rgb(var(--color-status-danger) / <alpha-value>)',
          'danger-bg': 'rgb(var(--color-status-danger-bg) / <alpha-value>)',
        },
        toast: {
          ok: 'rgb(var(--color-toast-ok) / <alpha-value>)',
          danger: 'rgb(var(--color-toast-danger) / <alpha-value>)',
          warn: 'rgb(var(--color-toast-warn) / <alpha-value>)',
          info: 'rgb(var(--color-toast-info) / <alpha-value>)',
        },
        demo: {
          bg: 'rgb(var(--color-demo-bg) / <alpha-value>)',
          ink: 'rgb(var(--color-demo-ink) / <alpha-value>)',
        },
        neopop: {
          outline: 'rgb(var(--color-neopop-outline) / <alpha-value>)',
        },
      },
      boxShadow: {
        'hard-sm': 'var(--shadow-hard-sm)',
        'hard-danger': 'var(--shadow-hard-danger)',
      },
      transitionTimingFunction: {
        pos: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      minHeight: {
        touch: '48px',
        cta: '56px',
      },
      minWidth: {
        touch: '48px',
      },
      spacing: {
        'safe-top': 'var(--app-safe-top)',
        'safe-right': 'var(--app-safe-right)',
        'safe-bottom': 'var(--app-safe-bottom)',
        'safe-left': 'var(--app-safe-left)',
      },
    },
  },
  plugins: [],
} satisfies Config;
