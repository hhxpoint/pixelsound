const opacityScale = Object.fromEntries(
  Array.from({ length: 101 }, (_, index) => [index, String(index / 100)])
)

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  darkMode: ['class'],
  theme: {
    extend: {
      opacity: opacityScale,
      colors: {
        canvas: 'rgb(var(--c-canvas) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        raised: 'rgb(var(--c-raised) / <alpha-value>)',
        sunken: 'rgb(var(--c-sunken) / <alpha-value>)',
        line: 'rgb(var(--c-line) / <alpha-value>)',
        stripe: 'rgb(var(--c-stripe) / <alpha-value>)',
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        faint: 'rgb(var(--c-faint) / <alpha-value>)',
        accent: 'rgb(var(--c-accent) / <alpha-value>)',
        imageaccent: 'rgb(var(--c-image) / <alpha-value>)',
        audioaccent: 'rgb(var(--c-audio) / <alpha-value>)',
        pos: 'rgb(var(--c-pos) / <alpha-value>)',
        warn: 'rgb(var(--c-warn) / <alpha-value>)',
        neg: 'rgb(var(--c-neg) / <alpha-value>)'
      },
      fontFamily: {
        sans: ['Inter Variable', 'Inter', '"Microsoft YaHei UI"', '"PingFang SC"', 'sans-serif'],
        display: [
          'Space Grotesk Variable',
          'Space Grotesk',
          'Inter Variable',
          '"Microsoft YaHei UI"',
          '"PingFang SC"',
          'sans-serif'
        ],
        serif: [
          'Instrument Serif',
          'Georgia',
          '"Microsoft YaHei UI"',
          '"PingFang SC"',
          'serif'
        ],
        mono: ['JetBrains Mono Variable', 'JetBrains Mono', 'Consolas', 'monospace']
      },
      borderRadius: {
        xl: '10px',
        '2xl': '12px',
        '3xl': '16px'
      },
      boxShadow: {
        card: '0 1px 0 0 rgb(255 255 255 / 0.03) inset, 0 10px 28px -20px rgb(0 0 0 / 0.65)',
        float: '0 28px 72px -24px rgb(0 0 0 / 0.7), 0 1px 0 0 rgb(255 255 255 / 0.05) inset',
        glow: '0 0 0 1px rgb(var(--c-accent) / 0.3), 0 12px 36px -18px rgb(var(--c-accent) / 0.35)'
      },
      transitionTimingFunction: {
        'out-quint': 'cubic-bezier(0.22, 1, 0.36, 1)'
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' }
        },
        floaty: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' }
        },
        pulseRing: {
          '0%': { transform: 'scale(0.9)', opacity: '0.5' },
          '100%': { transform: 'scale(1.6)', opacity: '0' }
        }
      },
      animation: {
        shimmer: 'shimmer 2.4s linear infinite',
        floaty: 'floaty 6s ease-in-out infinite',
        'pulse-ring': 'pulseRing 1.8s ease-out infinite'
      }
    }
  },
  plugins: []
}
