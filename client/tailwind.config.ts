import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        // Geist 走拉丁字形/数字/Lookads 字标，中文回落到系统黑体
        sans: [
          'Geist',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'PingFang SC',
          'Hiragino Sans GB',
          'Microsoft YaHei',
          'sans-serif',
        ],
        mono: ['Geist Mono', 'JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        // 电光钴蓝 —— 替换原 indigo «AI 紫» 默认色，识别度更高、明显是蓝不是紫
        brand: {
          50: '#ecf4ff',
          100: '#d6e7ff',
          200: '#b0d1ff',
          300: '#7eb2ff',
          400: '#4a8cff',
          500: '#1f6bf5',
          600: '#0d57e0',
          700: '#0d46b8',
          800: '#123f91',
          900: '#143873',
          950: '#0e2347',
        },
        // 热度语义色（0–100 热度分专用，属真实数据语义，非装饰）
        heat: {
          cold: '#94a3b8',
          warm: '#f59e0b',
          hot: '#f43f5e',
        },
      },
      boxShadow: {
        // 给阴影染上品牌色调，不用纯黑投影
        'brand-glow': '0 18px 40px -12px rgba(13, 87, 224, 0.35)',
        'card-soft': '0 1px 2px rgba(15,23,42,0.04), 0 12px 28px -12px rgba(15,23,42,0.12)',
      },
    },
  },
  plugins: [],
} satisfies Config;
