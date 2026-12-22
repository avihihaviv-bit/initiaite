/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
      },
      colors: {
        ink: { 950: '#07090a', 900: '#0b0e0f', 850: '#101415', 800: '#141a1b', 700: '#1c2426', 600: '#273133', 500: '#3a4648', 400: '#5d6b6d', 300: '#8c999a', 200: '#b9c3c3', 100: '#e3e8e7' },
        jade: { 300: '#86efac', 400: '#4ade80', 500: '#22c55e', 600: '#16a34a', 700: '#15803d', 900: '#0b3b21' },
      },
      boxShadow: { glow: '0 0 0 1px rgba(74,222,128,.25), 0 8px 40px -12px rgba(34,197,94,.35)' },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(6px)' }, '100%': { opacity: '1', transform: 'none' } },
      },
      animation: { 'fade-up': 'fade-up .35s cubic-bezier(.2,.8,.2,1) both' },
    },
  },
  plugins: [],
};
