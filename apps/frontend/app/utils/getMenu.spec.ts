import { describe, expect, it } from 'vitest'
import type { MenuRoutes } from '~/composables/useSettings'
import de from '~~/i18n/locales/de.json'
import en from '~~/i18n/locales/en.json'
import getMenu from './getMenu'

const flatten = (menu: MenuRoutes[]): MenuRoutes[] =>
  menu.flatMap((entry) => [entry, ...flatten(entry.children ?? [])])

// Same keys useSettings translates the titles with
const titleKeys = (menu: MenuRoutes[], parentKey = ''): string[] =>
  menu.flatMap((entry) => {
    const key = parentKey ? `${parentKey}.${entry.key}` : entry.key
    if (entry.children) {
      return [`menu.${key}.title`, ...titleKeys(entry.children, key)]
    }
    return [`menu.${key}`]
  })

const translate = (messages: object, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (message, part) =>
        (message as Record<string, unknown> | undefined)?.[part],
      messages,
    )

describe('getMenu', () => {
  const entries = flatten(getMenu())

  it('should give every entry a unique id', () => {
    const ids = entries.map((entry) => entry.id)

    expect(new Set(ids).size).toBe(ids.length)
  })

  it('should give every entry a unique key', () => {
    // the settings activate menu entries by key
    const keys = entries.map((entry) => entry.key)

    expect(new Set(keys).size).toBe(keys.length)
  })

  it('should link every page', () => {
    const pagesWithoutLink = entries.filter(
      (entry) => !entry.children && !entry.props?.to,
    )

    expect(pagesWithoutLink).toEqual([])
  })

  it.each(['admin', 'system'])('should protect every %s page', (key) => {
    const group = getMenu().find((entry) => entry.key === key)

    expect(group?.needPermission).toBe(true)
    expect(group?.children?.filter((entry) => !entry.needPermission)).toEqual(
      [],
    )
  })

  it('should order the groups and their pages', () => {
    // the pages used most during the party come first, the ones of the staff last
    expect(
      getMenu().map((group) => [
        group.key,
        group.children?.map((entry) => entry.key),
      ]),
    ).toEqual([
      [
        'general',
        ['timetable', 'seating', 'attendees', 'rules', 'faq', 'downloads'],
      ],
      [
        'gaming',
        [
          'playing',
          'gameSearch',
          'tournaments',
          'server',
          'gameInformation',
          'livestream',
        ],
      ],
      [
        'party',
        [
          'orders',
          'foodRuns',
          'board',
          'chat',
          'poll',
          'helpDesk',
          'duty',
          'recap',
        ],
      ],
      [
        'admin',
        [
          'checkIn',
          'announcementsAdmin',
          'sponsorsAdmin',
          'chatRooms',
          'ordersAdmin',
          'restaurants',
          'seatingAdmin',
          'games',
          'feedback',
        ],
      ],
      [
        'system',
        ['users', 'permissionGroups', 'settings', 'launcher', 'auditLog'],
      ],
    ])
  })

  it('should give the groups the ids of their menu rows', () => {
    // the backend seeds a row per group, a group without its row is never active
    expect(getMenu().map(({ id, key }) => ({ id, key }))).toEqual([
      { id: 1, key: 'general' },
      { id: 8, key: 'gaming' },
      { id: 40, key: 'party' },
      { id: 18, key: 'admin' },
      { id: 41, key: 'system' },
    ])
  })

  it('should show the icon of every entry on the same side', () => {
    // in front of the title, so that the entries of a group line up with the group
    const entriesWithoutIcon = entries.filter(
      (entry) => !entry.props?.prependIcon,
    )

    expect(entriesWithoutIcon).toEqual([])
  })

  it('should give every page its own icon', () => {
    // the sidebar lists all pages at once, equal icons would look like the same page
    const icons = entries
      .filter((entry) => !entry.children)
      .map((entry) => entry.props?.prependIcon)

    expect(new Set(icons).size).toBe(icons.length)
  })

  it('should allow the permission groups page with the route that lists the groups', () => {
    // the id of the menu row of the backend, the data comes from /admin/permission-groups instead of the page path
    expect(
      entries.find((entry) => entry.key === 'permissionGroups'),
    ).toMatchObject({
      id: 27,
      props: { to: '/admin/permissionGroups' },
      needPermission: true,
      permissionRouteName: 'permissionGroupsList',
    })
  })

  it('should allow the announcements admin page with the route that lists every announcement', () => {
    // the id of the menu row of the backend
    expect(
      entries.find((entry) => entry.key === 'announcementsAdmin'),
    ).toMatchObject({
      id: 28,
      props: { to: '/admin/announcements' },
      needPermission: true,
      permissionRouteName: 'announcementsAdminList',
    })
  })

  it('should allow the restaurants page only with the permission to manage them', () => {
    // the id of the menu row of the backend
    expect(entries.find((entry) => entry.key === 'restaurants')).toMatchObject({
      id: 42,
      props: { to: '/admin/restaurants' },
      needPermission: true,
      permissionRouteName: 'restaurantsManage',
    })
  })

  it('should allow the sponsors admin page with the route that lists the sponsors', () => {
    // the id of the menu row of the backend
    expect(
      entries.find((entry) => entry.key === 'sponsorsAdmin'),
    ).toMatchObject({
      id: 43,
      props: { to: '/admin/sponsors' },
      needPermission: true,
      permissionRouteName: 'sponsorsAdminList',
    })
  })

  it('should allow the chat rooms admin page with the permission to manage them', () => {
    // the id of the menu row of the backend
    expect(entries.find((entry) => entry.key === 'chatRooms')).toMatchObject({
      id: 46,
      props: { to: '/admin/chat-rooms' },
      needPermission: true,
      permissionRouteName: 'chatRoomsManage',
    })
  })

  it('should allow the attendees page with the route that lists them', () => {
    // the id of the menu row of the backend
    expect(entries.find((entry) => entry.key === 'attendees')).toMatchObject({
      id: 31,
      props: { to: '/general/attendees' },
      needPermission: true,
      permissionRouteName: 'attendeesList',
    })
  })

  it('the menu has the check-in entry with id 30 under admin', () => {
    // the id of the menu row of the backend
    const admin = getMenu().find((entry) => entry.id === 18)
    expect(
      admin?.children?.find((entry) => entry.key === 'checkIn'),
    ).toMatchObject({
      id: 30,
      props: { to: '/admin/check-in' },
      needPermission: true,
      permissionRouteName: 'attendanceList',
    })
  })

  it('the menu has the audit log entry with id 38 under system and permission auditLogList', () => {
    // the id of the menu row of the backend
    const system = getMenu().find((entry) => entry.id === 41)
    expect(
      system?.children?.find((entry) => entry.key === 'auditLog'),
    ).toMatchObject({
      id: 38,
      props: { to: '/admin/audit-log' },
      needPermission: true,
      permissionRouteName: 'auditLogList',
    })
  })

  it('the menu has board 33 and duty 34', () => {
    // the ids are the ones of the menu rows, the entries live in the frontend only
    const party = getMenu().find((entry) => entry.id === 40)
    expect(party?.children?.find((entry) => entry.id === 33)).toMatchObject({
      key: 'board',
      props: { to: '/general/board' },
      needPermission: true,
      permissionRouteName: 'boardList',
    })
    expect(party?.children?.find((entry) => entry.id === 34)).toMatchObject({
      key: 'duty',
      props: { to: '/general/duty' },
      needPermission: true,
      permissionRouteName: 'dutyList',
    })
  })

  it('lists the help desk with helpDeskCreate', () => {
    const party = getMenu().find((entry) => entry.id === 40)
    expect(party?.children?.find((entry) => entry.id === 35)).toMatchObject({
      key: 'helpDesk',
      props: { to: '/general/help-desk' },
      needPermission: true,
      permissionRouteName: 'helpDeskCreate',
    })
  })

  it('lists the food runs 39 with foodRunsList', () => {
    // The id is the one of the menu row the backend seeds.
    const party = getMenu().find((entry) => entry.id === 40)
    expect(party?.children?.find((entry) => entry.id === 39)).toMatchObject({
      key: 'foodRuns',
      props: { to: '/general/food-runs' },
      needPermission: true,
      permissionRouteName: 'foodRunsList',
    })
  })

  it('should have the public recap entry with id 32', () => {
    const party = getMenu().find((entry) => entry.key === 'party')

    const recap = party?.children?.find((entry) => entry.id === 32)
    expect(recap).toMatchObject({
      key: 'recap',
      props: { to: '/general/recap' },
    })
    // everyone may browse the Hall of Fame, the recap leaves out the money for them
    expect(recap?.needPermission).toBeUndefined()
  })

  it('has the chat entry', () => {
    const party = getMenu().find((entry) => entry.key === 'party')

    expect(party?.children?.find((entry) => entry.id === 45)).toMatchObject({
      key: 'chat',
      props: { to: '/general/chat' },
      needPermission: true,
      permissionRouteName: 'chatList',
    })
  })

  it('should only name a permission route for protected entries', () => {
    // usePermissions ignores the route name of entries without needPermission
    const ignoredRouteNames = entries.filter(
      (entry) => entry.permissionRouteName && !entry.needPermission,
    )

    expect(ignoredRouteNames).toEqual([])
  })

  it.each([
    ['de', de],
    ['en', en],
  ])('should have a %s title for every entry', (_, messages) => {
    const missingTitles = titleKeys(getMenu()).filter(
      (key) => typeof translate(messages, key) !== 'string',
    )

    expect(missingTitles).toEqual([])
  })
})
