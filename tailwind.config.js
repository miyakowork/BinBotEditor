/** @type {import('tailwindcss').Config} */
// 语义色全部来自 src/theme/tokens.ts 写入的 :root CSS 变量（单一来源）。
const tokenColors = [
  'background', 'foreground', 'card', 'card-foreground',
  'popover', 'popover-foreground', 'primary', 'primary-foreground',
  'secondary', 'secondary-foreground', 'muted', 'muted-foreground',
  'accent', 'accent-foreground', 'destructive', 'border',
  'input', 'ring', 'sidebar', 'sidebar-foreground', 'dim',
];

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
        xl: 'var(--radius-sheet)',
      },
      colors: Object.fromEntries(
        tokenColors.map((name) => [name, `rgb(var(--${name}) / <alpha-value>)`]),
      ),
      fontFamily: {
        sans: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', '"PingFang SC"', '"Helvetica Neue"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      animation: {
        spin: 'spin 800ms linear infinite',
        'save-pulse': 'save-pulse var(--motion-pulse) var(--ease-out) 1',
        'hold-shake': 'hold-shake var(--motion-fast) linear 2',
        'dialog-in': 'dialog-in var(--motion-panel) var(--ease-out) both',
        'fade-in': 'fade-in var(--motion-base) var(--ease-out) both',
      },
      keyframes: {
        'save-pulse': {
          '0%': { boxShadow: '0 0 0 0 rgba(61, 220, 132, 0.5)' },
          '100%': { boxShadow: '0 0 0 8px rgba(61, 220, 132, 0)' },
        },
        'hold-shake': {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%, 60%': { transform: 'translateX(-3px)' },
          '40%, 80%': { transform: 'translateX(3px)' },
        },
        'dialog-in': {
          from: { opacity: '0', scale: '0.985' },
          to: { opacity: '1', scale: '1' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.16, 1, 0.3, 1)',
        in: 'cubic-bezier(0.55, 0, 1, 0.45)',
        'in-out': 'cubic-bezier(0.45, 0, 0.55, 1)',
        spring: 'cubic-bezier(0.3, 1.25, 0.5, 1)',
      },
    },
  },
  plugins: [],
}
