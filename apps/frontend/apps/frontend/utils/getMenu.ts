import type { MenuRoutes } from '~/composables/useSettings'

export default () => {
  const menu: MenuRoutes[] = [
    {
      id: 1,
      key: 'general',
      props: { prependIcon: 'mdi-information', fluid: true },
      children: [
        {
          id: 2,
          key: 'rules',
          props: { to: '/general/rules', appendIcon: 'mdi-gavel' },
        },
        {
          id: 3,
          key: 'faq',
          props: {
            to: '/general/faq',
            appendIcon: 'mdi-frequently-asked-questions',
          },
        },
        {
          id: 4,
          key: 'poll',
          props: { to: '/general/poll', appendIcon: 'mdi-poll' },
        },
        {
          id: 5,
          key: 'downloads',
          props: { to: '/general/downloads', appendIcon: 'mdi-download' },
        },
        {
          id: 6,
          key: 'seating',
          props: { to: '/general/seating', appendIcon: 'mdi-seat' },
        },
        {
          id: 7,
          key: 'orders',
          props: { to: '/general/orders', appendIcon: 'mdi-order' },
        },
      ],
    },
    {
      id: 8,
      key: 'gaming',
      props: { prependIcon: 'mdi-gamepad', fluid: true },
      children: [
        {
          id: 9,
          key: 'gameInformation',
          props: { to: '/gaming/gameInformation', appendIcon: 'mdi-gamepad' },
        },
        {
          id: 10,
          key: 'server',
          props: { to: '/gaming/server', appendIcon: 'mdi-server' },
        },
        {
          id: 11,
          key: 'gameSearch',
          props: { to: '/gaming/gameSearch', appendIcon: 'mdi-account-search' },
        },
        {
          id: 12,
          key: 'playing',
          props: { to: '/gaming/playing', appendIcon: 'mdi-gamepad' },
        },
        {
          id: 13,
          key: 'timetable',
          props: { to: '/gaming/timetable', appendIcon: 'mdi-clock' },
        },
        {
          id: 14,
          key: 'livestream',
          props: { to: '/gaming/livestream', appendIcon: 'mdi-twitch' },
        },
        {
          id: 15,
          key: 'tournaments',
          props: { to: '/gaming/tournaments', appendIcon: 'mdi-tournament' },
        },
      ],
    },
    {
      id: 16,
      key: 'food',
      props: { prependIcon: 'mdi-food', fluid: true, to: '/food' },
    },
    {
      id: 17,
      key: 'technic',
      props: { prependIcon: 'mdi-tools', fluid: true, to: '/technic' },
    },
    {
      id: 18,
      key: 'admin',
      props: { prependIcon: 'mdi-account-cog', fluid: true },
      needPermission: true,
      children: [
        {
          id: 19,
          key: 'users',
          props: { to: '/admin/users', appendIcon: 'mdi-account' },
          needPermission: true,
        },
        {
          id: 20,
          key: 'feedback',
          props: { to: '/admin/feedback', appendIcon: 'mdi-comment' },
          needPermission: true,
        },
        {
          id: 21,
          key: 'settings',
          props: { to: '/admin/settings', appendIcon: 'mdi-cog' },
          needPermission: true,
          // every visitor loads the settings, only editing them is restricted
          permissionRouteName: 'settingsEdit',
        },
        {
          id: 22,
          key: 'logs',
          props: { to: '/admin/logs', appendIcon: 'mdi-history' },
          needPermission: true,
        },
        {
          id: 23,
          key: 'ordersAdmin',
          props: { to: '/admin/orders', appendIcon: 'mdi-order' },
          needPermission: true,
        },
        {
          id: 24,
          key: 'games',
          props: { to: '/admin/games', appendIcon: 'mdi-gamepad' },
          needPermission: true,
        },
      ],
    },
  ]

  return menu
}
