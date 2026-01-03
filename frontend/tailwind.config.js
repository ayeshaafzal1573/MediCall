/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'asani-primary': '#4388BC',
        'asani-light': '#81D2E7',
        'asani-highlight': '#02B6E0',
        'asani-dark': '#0A8AB4',
        'asani-deep': '#16477F',
        'asani-accent': '#EB9606',
      },
    },
  },
  plugins: [],
};