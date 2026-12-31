import {
  mdiAccount,
  mdiAccountCog,
  mdiAccountGroup,
  mdiAccountSearch,
  mdiBookOpenPageVariant,
  mdiBullhorn,
  mdiCart,
  mdiClipboardList,
  mdiClock,
  mdiCog,
  mdiComment,
  mdiDownload,
  mdiFloorPlan,
  mdiFood,
  mdiFrequentlyAskedQuestions,
  mdiGamepad,
  mdiGavel,
  mdiHistory,
  mdiInformation,
  mdiPoll,
  mdiSeat,
  mdiServer,
  mdiShieldAccount,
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
      props: { prependIcon: mdiInformation },
      children: [
        {
          id: 2,
          key: 'rules',
          props: { to: '/general/rules', prependIcon: mdiGavel },
        },
        {
          id: 3,
          key: 'faq',
          props: {
            to: '/general/faq',
            prependIcon: mdiFrequentlyAskedQuestions,
          },
        },
        {
          id: 4,
          key: 'poll',
          props: { to: '/general/poll', prependIcon: mdiPoll },
        },
        {
          id: 5,
          key: 'downloads',
          props: { to: '/general/downloads', prependIcon: mdiDownload },
        },
        {
          id: 6,
          key: 'seating',
          props: { to: '/general/seating', prependIcon: mdiSeat },
        },
        {
          id: 7,
          key: 'orders',
          props: { to: '/general/orders', prependIcon: mdiCart },
        },
      ],
    },
    {
      id: 8,
      key: 'gaming',
      props: { prependIcon: mdiGamepad },
      children: [
        {
          id: 9,
          key: 'gameInformation',
          // every entry has its own icon, the gamepad is the one of the games admin page
          props: {
            to: '/gaming/gameInformation',
            prependIcon: mdiBookOpenPageVariant,
          },
        },
        {
          id: 10,
          key: 'server',
          props: { to: '/gaming/server', prependIcon: mdiServer },
        },
        {
          id: 11,
          key: 'gameSearch',
          props: { to: '/gaming/gameSearch', prependIcon: mdiAccountSearch },
        },
        {
          id: 12,
          key: 'playing',
          props: { to: '/gaming/playing', prependIcon: mdiAccountGroup },
        },
        {
          id: 13,
          key: 'timetable',
          props: { to: '/gaming/timetable', prependIcon: mdiClock },
        },
        {
          id: 14,
          key: 'livestream',
          props: { to: '/gaming/livestream', prependIcon: mdiTwitch },
        },
        {
          id: 15,
          key: 'tournaments',
          props: { to: '/gaming/tournaments', prependIcon: mdiTournament },
        },
      ],
    },
    {
      id: 16,
      key: 'food',
      props: { prependIcon: mdiFood, to: '/food' },
    },
    {
      id: 17,
      key: 'technic',
      props: { prependIcon: mdiTools, to: '/technic' },
    },
    {
      id: 18,
      key: 'admin',
      props: { prependIcon: mdiAccountCog },
      needPermission: true,
      children: [
        {
          id: 19,
          key: 'users',
          props: { to: '/admin/users', prependIcon: mdiAccount },
          needPermission: true,
        },
        {
          id: 20,
          key: 'feedback',
          props: { to: '/admin/feedback', prependIcon: mdiComment },
          needPermission: true,
        },
        {
          id: 21,
          key: 'settings',
          props: { to: '/admin/settings', prependIcon: mdiCog },
          needPermission: true,
          // every visitor loads the settings, only editing them is restricted
          permissionRouteName: 'settingsEdit',
        },
        {
          id: 22,
          key: 'logs',
          props: { to: '/admin/logs', prependIcon: mdiHistory },
          needPermission: true,
        },
        {
          id: 23,
          key: 'ordersAdmin',
          props: { to: '/admin/orders', prependIcon: mdiClipboardList },
          needPermission: true,
        },
        {
          id: 26,
          key: 'games',
          props: { to: '/admin/games', prependIcon: mdiGamepad },
          needPermission: true,
        },
        {
          id: 27,
          key: 'permissionGroups',
          props: {
            to: '/admin/permissionGroups',
            prependIcon: mdiShieldAccount,
          },
          needPermission: true,
          // the page loads its data from /admin/permission-groups, not from its own path
          permissionRouteName: 'permissionGroupsList',
        },
        {
          id: 28,
          key: 'announcementsAdmin',
          props: { to: '/admin/announcements', prependIcon: mdiBullhorn },
          needPermission: true,
          permissionRouteName: 'announcementsAdminList',
        },
        {
          id: 29,
          key: 'seatingAdmin',
          // the seat is the one of the public page
          props: { to: '/admin/seating', prependIcon: mdiFloorPlan },
          needPermission: true,
          permissionRouteName: 'seatingPlansList',
        },
      ],
    },
  ]

  return menu
}
