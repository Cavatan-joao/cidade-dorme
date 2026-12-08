/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        night: { 950: '#04060d', 900: '#080d1b', 800: '#0e1630', 700: '#17234a', 600: '#243462' },
        silver: { 100: '#f3f5fa', 200: '#dfe3ee', 300: '#c3c9d8', 400: '#98a1b8', 500: '#6d7791' },
        blood: { 500: '#b4344a', 600: '#8f2338' },
        moon: '#e9edf8',
      },
      fontFamily: {
        serif: ['Cinzel', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        rise: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } },
        drift: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-3px)' } },
      },
      animation: { rise: 'rise .35s ease-out both', drift: 'drift 4s ease-in-out infinite' },
    },
  },
  plugins: [],
};
