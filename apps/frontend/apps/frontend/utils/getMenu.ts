import {
  mdiAccount,
  mdiAccountCog,
  mdiAccountSearch,
  mdiCart,
  mdiClock,
  mdiCog,
  mdiComment,
  mdiDownload,
  mdiFood,
  mdiFrequentlyAskedQuestions,
  mdiGamepad,
  mdiGavel,
  mdiHistory,
  mdiInformation,
  mdiPoll,
  mdiSeat,
  mdiServer,
  mdiTools,
  mdiTournament,
  mdiTwitch,
} from '@mdi/js'
import type { MenuRoutes } from '~/composables/useSettings'

export default () => {
  const menu: MenuRoutes[] = [
    {
      id: 1,
      key: 'general',
      props: { prependIcon: mdiInformation, fluid: true },
      children: [
        {
          id: 2,
          key: 'rules',
          props: { to: '/general/rules', appendIcon: mdiGavel },
        },
        {
          id: 3,
          key: 'faq',
          props: {
            to: '/general/faq',
            appendIcon: mdiFrequentlyAskedQuestions,
          },
        },
        {
          id: 4,
          key: 'poll',
          props: { to: '/general/poll', appendIcon: mdiPoll },
        },
        {
          id: 5,
          key: 'downloads',
          props: { to: '/general/downloads', appendIcon: mdiDownload },
        },
        {
          id: 6,
          key: 'seating',
          props: { to: '/general/seating', appendIcon: mdiSeat },
        },
        {
          id: 7,
          key: 'orders',
          props: { to: '/general/orders', appendIcon: mdiCart },
        },
      ],
    },
    {
      id: 8,
      key: 'gaming',
      props: { prependIcon: mdiGamepad, fluid: true },
      children: [
        {
          id: 9,
          key: 'gameInformation',
          props: { to: '/gaming/gameInformation', appendIcon: mdiGamepad },
        },
        {
          id: 10,
          key: 'server',
          props: { to: '/gaming/server', appendIcon: mdiServer },
        },
        {
          id: 11,
          key: 'gameSearch',
          props: { to: '/gaming/gameSearch', appendIcon: mdiAccountSearch },
        },
        {
          id: 12,
          key: 'playing',
          props: { to: '/gaming/playing', appendIcon: mdiGamepad },
        },
        {
          id: 13,
          key: 'timetable',
          props: { to: '/gaming/timetable', appendIcon: mdiClock },
        },
        {
          id: 14,
          key: 'livestream',
          props: { to: '/gaming/livestream', appendIcon: mdiTwitch },
        },
        {
          id: 15,
          key: 'tournaments',
          props: { to: '/gaming/tournaments', appendIcon: mdiTournament },
        },
      ],
    },
    {
      id: 16,
      key: 'food',
      props: { prependIcon: mdiFood, fluid: true, to: '/food' },
    },
    {
      id: 17,
      key: 'technic',
      props: { prependIcon: mdiTools, fluid: true, to: '/technic' },
    },
    {
      id: 18,
      key: 'admin',
      props: { prependIcon: mdiAccountCog, fluid: true },
      needPermission: true,
      children: [
        {
          id: 19,
          key: 'users',
          props: { to: '/admin/users', appendIcon: mdiAccount },
          needPermission: true,
        },
        {
          id: 20,
          key: 'feedback',
          props: { to: '/admin/feedback', appendIcon: mdiComment },
          needPermission: true,
        },
        {
          id: 21,
          key: 'settings',
          props: { to: '/admin/settings', appendIcon: mdiCog },
          needPermission: true,
          // every visitor loads the settings, only editing them is restricted
          permissionRouteName: 'settingsEdit',
        },
        {
          id: 22,
          key: 'logs',
          props: { to: '/admin/logs', appendIcon: mdiHistory },
          needPermission: true,
        },
        {
          id: 23,
          key: 'ordersAdmin',
          props: { to: '/admin/orders', appendIcon: mdiCart },
          needPermission: true,
        },
        {
          id: 26,
          key: 'games',
          props: { to: '/admin/games', appendIcon: mdiGamepad },
          needPermission: true,
        },
      ],
    },
  ]

  return menu
}
