import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// The padded icons (maskable, Apple touch) sit on the dark app background instead of the preset's white.
const resizeOptions = { background: '#0d1117' }

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions },
    apple: { ...minimal2023Preset.apple, resizeOptions },
  },
  images: ['public/logo.svg'],
})
