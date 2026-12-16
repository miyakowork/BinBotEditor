/** @type {import('tailwindcss').Config} */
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
      },
      colors: {
        ...Object.fromEntries([
          'background', 'foreground', 'card', 'card-foreground',
          'popover', 'popover-foreground', 'primary', 'primary-foreground',
          'secondary', 'secondary-foreground', 'muted', 'muted-foreground',
          'accent', 'accent-foreground', 'destructive', 'border',
          'input', 'ring', 'sidebar', 'sidebar-foreground',
        ].map((name) => [name, `rgb(var(--${name}) / <alpha-value>)`])),
        brand: {
          DEFAULT: '#7047E8',
          strong: '#6038D9',
        },
      },
    },
  },
  plugins: [],
}
