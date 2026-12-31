import {
  mdiAccount,
  mdiAccountCheck,
  mdiAccountCog,
  mdiAccountGroup,
  mdiAccountSearch,
  mdiBookOpenPageVariant,
  mdiBulletinBoard,
  mdiCalendarClock,
  mdiLifebuoy,
  mdiBullhorn,
  mdiCardAccountDetails,
  mdiCart,
  mdiChat,
  mdiClipboardList,
  mdiClock,
  mdiCog,
  mdiComment,
  mdiDownload,
  mdiFloorPlan,
  mdiForum,
  mdiFrequentlyAskedQuestions,
  mdiGamepad,
  mdiGavel,
  mdiHandshake,
  mdiHistory,
  mdiInformation,
  mdiPartyPopper,
  mdiPizza,
  mdiPoll,
  mdiRocketLaunch,
  mdiSeat,
  mdiServer,
  mdiShieldAccount,
  mdiSilverwareForkKnife,
  mdiTournament,
  mdiTrophy,
  mdiTune,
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
          id: 13,
          key: 'timetable',
          props: { to: '/gaming/timetable', prependIcon: mdiClock },
        },
        {
          id: 6,
          key: 'seating',
          props: { to: '/general/seating', prependIcon: mdiSeat },
        },
        {
          id: 31,
          key: 'attendees',
          props: {
            to: '/general/attendees',
            prependIcon: mdiCardAccountDetails,
          },
          needPermission: true,
          permissionRouteName: 'attendeesList',
        },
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
          id: 5,
          key: 'downloads',
          props: { to: '/general/downloads', prependIcon: mdiDownload },
        },
      ],
    },
    {
      id: 8,
      key: 'gaming',
      props: { prependIcon: mdiGamepad },
      children: [
        {
          id: 12,
          key: 'playing',
          props: { to: '/gaming/playing', prependIcon: mdiAccountGroup },
        },
        {
          id: 11,
          key: 'gameSearch',
          props: { to: '/gaming/gameSearch', prependIcon: mdiAccountSearch },
        },
        {
          id: 15,
          key: 'tournaments',
          props: { to: '/gaming/tournaments', prependIcon: mdiTournament },
        },
        {
          id: 10,
          key: 'server',
          props: { to: '/gaming/server', prependIcon: mdiServer },
        },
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
          id: 14,
          key: 'livestream',
          props: { to: '/gaming/livestream', prependIcon: mdiTwitch },
        },
      ],
    },
    {
      id: 40,
      key: 'party',
      props: { prependIcon: mdiPartyPopper },
      children: [
        {
          id: 7,
          key: 'orders',
          props: { to: '/general/orders', prependIcon: mdiCart },
        },
        {
          id: 39,
          key: 'foodRuns',
          props: { to: '/general/food-runs', prependIcon: mdiPizza },
          needPermission: true,
          permissionRouteName: 'foodRunsList',
        },
        {
          id: 33,
          key: 'board',
          props: { to: '/general/board', prependIcon: mdiBulletinBoard },
          needPermission: true,
          permissionRouteName: 'boardList',
        },
        {
          id: 45,
          key: 'chat',
          props: { to: '/general/chat', prependIcon: mdiChat },
          needPermission: true,
          permissionRouteName: 'chatList',
        },
        {
          id: 4,
          key: 'poll',
          props: { to: '/general/poll', prependIcon: mdiPoll },
        },
        {
          id: 35,
          key: 'helpDesk',
          props: { to: '/general/help-desk', prependIcon: mdiLifebuoy },
          needPermission: true,
          permissionRouteName: 'helpDeskCreate',
        },
        {
          id: 34,
          key: 'duty',
          props: { to: '/general/duty', prependIcon: mdiCalendarClock },
          needPermission: true,
          permissionRouteName: 'dutyList',
        },
        {
          id: 32,
          key: 'recap',
          props: { to: '/general/recap', prependIcon: mdiTrophy },
        },
      ],
    },
    {
      id: 18,
      key: 'admin',
      props: { prependIcon: mdiAccountCog },
      needPermission: true,
      children: [
        {
          id: 30,
          key: 'checkIn',
          props: { to: '/admin/check-in', prependIcon: mdiAccountCheck },
          needPermission: true,
          permissionRouteName: 'attendanceList',
        },
        {
          id: 28,
          key: 'announcementsAdmin',
          props: { to: '/admin/announcements', prependIcon: mdiBullhorn },
          needPermission: true,
          permissionRouteName: 'announcementsAdminList',
        },
        {
          id: 43,
          key: 'sponsorsAdmin',
          props: { to: '/admin/sponsors', prependIcon: mdiHandshake },
          needPermission: true,
          permissionRouteName: 'sponsorsAdminList',
        },
        {
          id: 46,
          key: 'chatRooms',
          props: { to: '/admin/chat-rooms', prependIcon: mdiForum },
          needPermission: true,
          permissionRouteName: 'chatRoomsManage',
        },
        {
          id: 23,
          key: 'ordersAdmin',
          props: { to: '/admin/orders', prependIcon: mdiClipboardList },
          needPermission: true,
          permissionRouteName: 'ordersAdminList',
        },
        {
          id: 42,
          key: 'restaurants',
          props: {
            to: '/admin/restaurants',
            prependIcon: mdiSilverwareForkKnife,
          },
          needPermission: true,
          permissionRouteName: 'restaurantsManage',
        },
        {
          id: 29,
          key: 'seatingAdmin',
          // the seat is the one of the public page
          props: { to: '/admin/seating', prependIcon: mdiFloorPlan },
          needPermission: true,
          permissionRouteName: 'seatingPlansList',
        },
        {
          id: 26,
          key: 'games',
          props: { to: '/admin/games', prependIcon: mdiGamepad },
          needPermission: true,
          permissionRouteName: 'gamesList',
        },
        {
          id: 20,
          key: 'feedback',
          props: { to: '/admin/feedback', prependIcon: mdiComment },
          needPermission: true,
          permissionRouteName: 'feedbackList',
        },
      ],
    },
    {
      id: 41,
      key: 'system',
      props: { prependIcon: mdiTune },
      needPermission: true,
      children: [
        {
          id: 19,
          key: 'users',
          props: { to: '/admin/users', prependIcon: mdiAccount },
          needPermission: true,
          permissionRouteName: 'usersList',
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
          id: 21,
          key: 'settings',
          props: { to: '/admin/settings', prependIcon: mdiCog },
          needPermission: true,
          // every visitor loads the settings, only editing them is restricted
          permissionRouteName: 'settingsEdit',
        },
        {
          id: 44,
          key: 'launcher',
          props: { to: '/admin/launcher', prependIcon: mdiRocketLaunch },
          needPermission: true,
          permissionRouteName: 'launcherSettingsList',
        },
        {
          id: 38,
          key: 'auditLog',
          props: { to: '/admin/audit-log', prependIcon: mdiHistory },
          needPermission: true,
          permissionRouteName: 'auditLogList',
        },
      ],
    },
  ]

  return menu
}
