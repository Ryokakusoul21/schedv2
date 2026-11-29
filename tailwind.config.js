/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: 'rgb(var(--rgb-primary) / <alpha-value>)', hover: 'rgb(var(--rgb-primary-hover) / <alpha-value>)' },
        secondary: 'rgb(var(--rgb-secondary) / <alpha-value>)',
        accent: { DEFAULT: 'rgb(var(--rgb-accent) / <alpha-value>)', light: 'rgb(var(--rgb-accent-light) / <alpha-value>)' },
        bg: 'rgb(var(--rgb-bg) / <alpha-value>)', surface: { DEFAULT: 'rgb(var(--rgb-surface) / <alpha-value>)', muted: 'rgb(var(--rgb-surface-muted) / <alpha-value>)' },
        ink: { DEFAULT: 'rgb(var(--rgb-ink) / <alpha-value>)', soft: 'rgb(var(--rgb-ink-soft) / <alpha-value>)' },
        line: 'rgb(var(--rgb-line) / <alpha-value>)',
        success: 'rgb(var(--rgb-success) / <alpha-value>)', warning: 'rgb(var(--rgb-warning) / <alpha-value>)', danger: 'rgb(var(--rgb-danger) / <alpha-value>)',
      },
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'] },
      boxShadow: { card: '0 4px 16px rgba(21,34,56,.08)', soft: '0 1px 3px rgba(21,34,56,.06)' },
      borderRadius: { xl2: '1.25rem' },
      keyframes: {
        rise: { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: { rise: 'rise .2s ease-out both' },
    },
  },
  plugins: [],
}
