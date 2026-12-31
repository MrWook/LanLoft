import type { AppHeadMetaObject } from 'nuxt/schema'
import pkg from '../../../package.json'

export default {
  title: pkg.name,
  meta: [
    {
      charset: 'utf-8',
    },
    {
      name: 'viewport',
      content: 'width=device-width, initial-scale=1',
    },

    {
      name: 'description',
      content: pkg.description,
    },
    {
      name: 'author',
      content: pkg.author,
    },
    {
      name: 'version',
      content: pkg.version,
    },
    {
      name: 'keywords',
      content: 'default, superSite, rofl',
    },
    {
      name: 'robots',
      // private site, matches the Disallow in robots.txt
      content: 'noindex,nofollow',
    },
  ],
  link: [
    {
      rel: 'apple-touch-icon',
      type: 'image/x-icon',
      sizes: '180x180',
      href: '/apple-touch-icon.png',
    },
    {
      rel: 'icon',
      type: 'image/png',
      sizes: '32x32',
      href: '/favicon-32x32.png',
    },
    {
      rel: 'icon',
      type: 'image/png',
      sizes: '16x16',
      href: '/favicon-16x16.png',
    },
    {
      rel: 'mask-icon',
      href: '/safari-pinned-tab.svg',
      color: '#000f14',
    },

    {
      rel: 'icon',
      type: 'image/x-icon',
      href: '/favicon.ico',
    },
  ],
  noscript: [
    {
      textContent: 'This website requires JavaScript to work properly.',
    },
  ],
} satisfies AppHeadMetaObject
