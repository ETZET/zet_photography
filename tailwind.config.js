/** @type {import('tailwindcss').Config} */
export default {
    content: [
      "./index.html",
      "./src/**/*.{js,ts,jsx,tsx}",
      // generated data on one 390 KB line: no class names, and scanning it takes minutes
      "!./src/**/*Table.js",
    ],
    theme: {
      extend: {},
    },
    plugins: [],
  }