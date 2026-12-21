/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html','./src/**/*.{js,ts,jsx,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        primary: 'var(--primary)', secondary: 'var(--tint)', surface: 'var(--surface)',
        ink: 'var(--ink)', subtle: 'var(--muted)', field: 'var(--green)', edge:'var(--line)',
        stone: { 50:'var(--paper)', 100:'var(--soft)', 200:'var(--line)', 300:'var(--border)' },
        slate: { 600:'var(--muted)', 700:'var(--muted)', 800:'var(--ink)', 900:'var(--ink)' },
        emerald: { 50:'var(--tint)', 100:'var(--tint)' },
        amber: { 50:'var(--warn-bg)', 200:'var(--warn)', 900:'var(--warn)', 950:'var(--warn)' },
        red: { 50:'var(--danger-bg)', 800:'var(--danger)', 900:'var(--danger)' },
      },
      fontFamily: { sans: ['var(--font)'], display: ['var(--heading)'] },
      borderRadius: { lg:'var(--radius-sm)', '2xl':'var(--radius)' },
      screens: { compact: '741px', rail: '901px' },
    },
  },
  plugins: [],
};
