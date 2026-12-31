// eslint-disable-next-line import/no-relative-packages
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
  dir: 'auto',
  lang: 'de-DE',
  background_color: '#121212',
  theme_color: '#212121',
  appleStatusBarStyle: 'black-translucent',
  display: 'standalone',
  orientation: 'any',
  start_url: './?pwa',
  version: pkg.version,
  pixel_art: false,
  loadManifestWithCredentials: process.env.NODE_ENV === 'stage',
}
