/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'medicall-primary': '#4388BC',
        'medicall-light': '#81D2E7',
        'medicall-highlight': '#02B6E0',
        'medicall-dark': '#0A8AB4',
        'medicall-deep': '#16477F',
        'medicall-accent': '#EB9606',
      },
    },
  },
  plugins: [],
};