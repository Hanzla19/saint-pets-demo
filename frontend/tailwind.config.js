/** Design system: the six brand colors from the brief + a few derived tints. */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        forest: { DEFAULT: '#123C32', 700: '#1B5244', 800: '#154538', 950: '#0B2A22' },
        cream: { DEFAULT: '#F8F5EC', 200: '#EFEADA', 300: '#E5DEC9' },
        sage: { DEFAULT: '#B7CDB7', 300: '#CFDECF', 600: '#7E9F85' },
        champagne: { DEFAULT: '#D6B56D', 300: '#E6CE9B', 700: '#A98536' },
        charcoal: { DEFAULT: '#202824', 600: '#46514B' },
      },
      fontFamily: {
        display: ['"Fraunces Variable"', 'Georgia', 'serif'],
        sans: ['"Figtree Variable"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        // Tinted with the brand green rather than neutral grey, layered for depth.
        lift: '0 1px 0 rgba(18,60,50,.05), 0 12px 28px -14px rgba(18,60,50,.35), 0 30px 60px -30px rgba(18,60,50,.30)',
        glow: '0 0 0 1px rgba(214,181,109,.45), 0 24px 60px -24px rgba(214,181,109,.45)',
      },
      keyframes: {
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        pulseDot: { '0%,100%': { opacity: 1, transform: 'scale(1)' }, '50%': { opacity: .45, transform: 'scale(1.6)' } },
      },
      animation: { marquee: 'marquee 38s linear infinite', pulseDot: 'pulseDot 2s ease-in-out infinite' },
    },
  },
  plugins: [],
};
