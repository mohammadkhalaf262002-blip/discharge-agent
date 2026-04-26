import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 50: '#f6f7f9', 100: '#e9ecf1', 800: '#1a1f2b', 900: '#0d1017' },
        clinical: { 500: '#2d6cdf', 600: '#1f56b8' },
        ok: '#15803d',
        warn: '#b45309',
        bad: '#b91c1c',
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
