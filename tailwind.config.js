/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#12303B', soft: '#3E5963', faint: '#6F858D' },
        sun: { DEFAULT: '#F2A900', dark: '#C98B00', light: '#FFF4D6' },
        canvas: '#F2F5F4',
        line: '#DCE4E2',
        ok: { DEFAULT: '#1F8A5B', light: '#E3F4EC' },
        warn: { DEFAULT: '#B7791F', light: '#FFF4D6' },
        bad: { DEFAULT: '#C0392B', light: '#FBE9E7' },
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Noto Sans', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
