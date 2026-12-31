import type { ModuleOptions } from '@vite-pwa/nuxt'
import pkg from '../../../package.json'

export default {
  name: pkg.name,
  short_name: pkg.name,
  description: pkg.description,
  icons: [
    {
      src: '/android-chrome-192x192.png?v=3',
      sizes: '192x192',
      type: 'image/png',
    },
  ],
  lang: 'de-DE',
  background_color: '#121212',
  theme_color: '#212121',
  display: 'standalone',
  orientation: 'any',
  start_url: './?pwa',
} satisfies Exclude<ModuleOptions['manifest'], false | undefined>
