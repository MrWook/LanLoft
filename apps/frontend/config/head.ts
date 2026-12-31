// eslint-disable-next-line import/no-relative-packages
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
      hid: 'description',
      name: 'description',
      content: pkg.description,
    },
    {
      hid: 'author',
      name: 'author',
      content: pkg.author,
    },
    {
      hid: 'version',
      name: 'version',
      content: pkg.version,
    },
    {
      hid: 'keywords',
      name: 'keywords',
      content: 'default, superSite, rofl',
    },
    {
      hid: 'robots',
      name: 'robots',
      content: 'index,follow',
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
  metaInfo: {
    noscript: [
      {
        innerHTML: 'This website requires JavaScript to work properly.',
      },
    ],
  },
}
