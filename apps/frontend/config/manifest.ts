import type { ModuleOptions } from '@vite-pwa/nuxt'
export default {
  name: 'LanLoft',
  short_name: 'LanLoft',
  description:
    'Timetable, servers, tournaments, orders and news of the LAN party',
  icons: [
    {
      src: '/android-chrome-192x192.png?v=3',
      sizes: '192x192',
      type: 'image/png',
    },
    {
      src: '/android-chrome-512x512.png',
      sizes: '512x512',
      type: 'image/png',
    },
    {
      // the logo within the safe zone, so the launcher's mask cuts nothing off
      src: '/maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
  lang: 'de-DE',
  // the background of the theme (plugins/vuetify.ts), so the splash screen matches the app
  background_color: '#0B0D12',
  theme_color: '#0B0D12',
  display: 'standalone',
  orientation: 'any',
  start_url: './?pwa',
} satisfies Exclude<ModuleOptions['manifest'], false | undefined>
