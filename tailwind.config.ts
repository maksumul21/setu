import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Single calm accent (teal). Everything else is neutral slate on white.
        brand: {
          50: '#effcf9',
          100: '#c9f5ec',
          200: '#94eadb',
          300: '#58d7c4',
          400: '#2abca9',
          500: '#13a08f',
          600: '#0d8175',
          700: '#0f675f',
          800: '#11524d',
          900: '#134541',
        },
      },
      fontFamily: {
        sans: ['var(--font-bangla)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
