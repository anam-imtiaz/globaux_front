import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#1d3572',
          blue: '#1d4ed8',
          accent: '#2a4fa3',
          teal: '#3b5fc0',
        },
      },
    },
  },
  plugins: [],
}

export default config
