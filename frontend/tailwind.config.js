/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6ff',
          100: '#d9ebff',
          500: '#1d4ed8',
          600: '#1e40af',
          900: '#0f172a',
        },
      },
    },
  },
  plugins: [],
};
