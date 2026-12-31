import { describe, expect, it } from 'vitest'
import type { MenuRoutes } from '~/composables/useSettings'
import de from '~~/apps/i18n/locales/de.json'
import en from '~~/apps/i18n/locales/en.json'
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

  it('should protect every admin page', () => {
    const admin = getMenu().find((entry) => entry.key === 'admin')

    expect(admin?.needPermission).toBe(true)
    expect(admin?.children?.filter((entry) => !entry.needPermission)).toEqual(
      [],
    )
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

  it('the menu has the audit log entry with id 38 under admin and permission auditLogList', () => {
    // the id of the menu row of the backend
    const admin = getMenu().find((entry) => entry.id === 18)
    expect(
      admin?.children?.find((entry) => entry.key === 'auditLog'),
    ).toMatchObject({
      id: 38,
      props: { to: '/admin/audit-log' },
      needPermission: true,
      permissionRouteName: 'auditLogList',
    })
  })

  it('the menu has board 33 and duty 34', () => {
    // the ids are the ones of the menu rows, the entries live in the frontend only
    const general = getMenu().find((entry) => entry.id === 1)
    expect(general?.children?.find((entry) => entry.id === 33)).toMatchObject({
      key: 'board',
      props: { to: '/general/board' },
      needPermission: true,
      permissionRouteName: 'boardList',
    })
    expect(general?.children?.find((entry) => entry.id === 34)).toMatchObject({
      key: 'duty',
      props: { to: '/general/duty' },
      needPermission: true,
      permissionRouteName: 'dutyList',
    })
  })

  it('lists the help desk with helpDeskCreate', () => {
    const general = getMenu().find((entry) => entry.id === 1)
    expect(general?.children?.find((entry) => entry.id === 35)).toMatchObject({
      key: 'helpDesk',
      props: { to: '/general/help-desk' },
      needPermission: true,
      permissionRouteName: 'helpDeskCreate',
    })
  })

  it('lists the food runs 39 with foodRunsList', () => {
    // The id is the one of the menu row the backend seeds.
    const general = getMenu().find((entry) => entry.id === 1)
    expect(general?.children?.find((entry) => entry.id === 39)).toMatchObject({
      key: 'foodRuns',
      props: { to: '/general/food-runs' },
      needPermission: true,
      permissionRouteName: 'foodRunsList',
    })
  })

  it('should have the public recap entry with id 32', () => {
    const general = getMenu().find((entry) => entry.key === 'general')

    const recap = general?.children?.find((entry) => entry.id === 32)
    expect(recap).toMatchObject({
      key: 'recap',
      props: { to: '/general/recap' },
    })
    // everyone may browse the Hall of Fame, the recap leaves out the money for them
    expect(recap?.needPermission).toBeUndefined()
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
