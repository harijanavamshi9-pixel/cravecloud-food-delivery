/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Outfit"', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#FFF4EE',
          100: '#FFE4D6',
          200: '#FFC5AC',
          500: '#FF5A1F',
          600: '#E8450B',
          700: '#C23406',
        },
        crimson: {
          500: '#E23744',
          600: '#CB202D',
        },
      },
      boxShadow: {
        card: '0 4px 20px -2px rgba(28, 25, 23, 0.06), 0 2px 8px -2px rgba(28, 25, 23, 0.04)',
        'card-hover': '0 14px 32px -4px rgba(255, 90, 31, 0.14), 0 6px 14px -4px rgba(28, 25, 23, 0.06)',
      },
    },
  },
  plugins: [],
};
