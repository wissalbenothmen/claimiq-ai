/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        // Map to CSS variables so the whole UI re-themes via :root
        brand: {
          50:  'var(--brand-50)',
          100: 'var(--brand-100)',
          300: 'var(--brand-300)',
          400: 'var(--brand-400)',
          500: 'var(--brand-500)',
          600: 'var(--brand-600)',
          700: 'var(--brand-700)',
        },
        accent: {
          500: 'var(--accent-500)',
          600: 'var(--accent-600)',
        },
        risk: {
          low:      'var(--risk-low)',
          med:      'var(--risk-med)',
          high:     'var(--risk-high)',
          critical: 'var(--risk-critical)',
        },
        fg:      'var(--fg)',
        'fg-mute': 'var(--fg-mute)',
        'fg-dim':  'var(--fg-dim)',
        bg:        'var(--bg)',
        'bg-elev': 'var(--bg-elev)',
        'bg-card': 'var(--bg-card)',
        border:    'var(--border)',
        'border-strong': 'var(--border-strong)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        '4xl': '2rem',
      },
      boxShadow: {
        glow: '0 0 32px -8px rgba(99,102,241,0.45)',
        'glow-lg': '0 0 60px -10px rgba(99,102,241,0.6)',
        'glow-danger': '0 0 32px -8px rgba(239,68,68,0.45)',
      },
      animation: {
        'fade-in': 'fadeIn 260ms cubic-bezier(.22,1,.36,1) both',
        'count-up': 'countUp 600ms cubic-bezier(.22,1,.36,1) both',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        countUp: {
          '0%': { opacity: '0', transform: 'translateY(4px) scale(0.96)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
    },
  },
  plugins: [],
}
