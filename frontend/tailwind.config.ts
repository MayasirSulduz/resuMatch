import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['var(--font-jakarta)', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        ink: { DEFAULT: '#1F1B4D', soft: '#4B4780', mute: '#7A76A8' },
        lav: { 50: '#F7F4FF', 100: '#EEE8FF', 200: '#DDD3FB', 300: '#CABCF7', 400: '#B2A0F2', 500: '#8B6CEF', 600: '#6D4DDB', 700: '#4F35AD' },
        mint: { 100: '#E0F6EA', 200: '#BFECD3', 400: '#5FD1A0', 600: '#1E9A62', 700: '#157A4C' },
        peach: { 100: '#FFEADD', 200: '#FFD8C0', 400: '#FFB38A', 600: '#D4683A' },
        sky: { 100: '#E0EFFD', 200: '#C5E0FB', 400: '#7DB8F2', 600: '#2D7CD0' },
        coral: { 300: '#FF9D90', 400: '#FF7B6B', 500: '#F4604F', 600: '#DB4A39' },
      },
    },
  },
  plugins: [],
};
export default config;
