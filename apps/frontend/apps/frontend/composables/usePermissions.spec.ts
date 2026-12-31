import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import grantPermissions from '~~/tests/utils/grantPermissions'
import usePermissions from './usePermissions'
import useSettings, { type MenuRoutes } from './useSettings'
import useUser from './useUser'

const menu: MenuRoutes[] = [
  {
    id: 1,
    key: 'general',
    isActive: true,
    children: [
      { id: 2, key: 'rules', isActive: true, props: { to: '/general/rules' } },
      { id: 3, key: 'poll', isActive: false, props: { to: '/general/poll' } },
    ],
  },
  {
    id: 4,
    key: 'admin',
    isActive: true,
    needPermission: true,
    children: [
      {
        id: 5,
        key: 'users',
        isActive: true,
        needPermission: true,
        props: { to: '/admin/users' },
      },
      {
        id: 6,
        key: 'settings',
        isActive: true,
        needPermission: true,
        permissionRouteName: 'settingsEdit',
        props: { to: '/admin/settings' },
      },
      {
        id: 7,
        key: 'feedback',
        isActive: false,
        needPermission: true,
        props: { to: '/admin/feedback' },
      },
    ],
  },
]

const allowRoute = (method: string, url: string, name = 'someRoute') => {
  const { user } = useUser()
  user.value.isLoggedIn = true
  user.value.permissions.push({ name, method, url, isPermissionNeeded: true })
}

const keys = (entries: MenuRoutes[]): unknown[] =>
  entries.map((entry) =>
    entry.children ? { [entry.key]: keys(entry.children) } : entry.key,
  )

describe('usePermissions', () => {
  beforeEach(() => {
    useSettings().settings.value.menu = structuredClone(menu)
  })

  describe('userMenu', () => {
    it('should only show the active public pages to guests', () => {
      const { userMenu } = usePermissions()

      expect(keys(userMenu.value)).toEqual([{ general: ['rules'] }])
    })

    it('should show the pages whose data the user may load', () => {
      allowRoute('GET', '/api/admin/users')

      const { userMenu } = usePermissions()

      expect(keys(userMenu.value)).toEqual([
        { general: ['rules'] },
        { admin: ['users'] },
      ])
    })

    it('should show a page with a permission route name only with that route', () => {
      // every visitor may load the settings
      allowRoute('GET', '/api/admin/settings')
      const { userMenu } = usePermissions()

      expect(keys(userMenu.value)).toEqual([{ general: ['rules'] }])

      grantPermissions('settingsEdit')

      expect(keys(usePermissions().userMenu.value)).toEqual([
        { general: ['rules'] },
        { admin: ['settings'] },
      ])
    })

    it('should hide inactive pages even with permission', () => {
      allowRoute('GET', '/api/admin/feedback')

      const { userMenu } = usePermissions()

      expect(keys(userMenu.value)).toEqual([{ general: ['rules'] }])
    })

    it('should update the menu after login', async () => {
      const { userMenu } = usePermissions()
      const { user } = useUser()

      user.value.permissions = [
        {
          name: 'usersList',
          method: 'get',
          url: '/api/admin/users',
          isPermissionNeeded: true,
        },
      ]
      user.value.isLoggedIn = true
      await nextTick()

      expect(keys(userMenu.value)).toEqual([
        { general: ['rules'] },
        { admin: ['users'] },
      ])
    })

    // an admin who changes the user's group, which checkUser then loads
    it('should follow a change of the permissions while logged in', () => {
      allowRoute('GET', '/api/admin/users')
      const { userMenu } = usePermissions()
      expect(keys(userMenu.value)).toEqual([
        { general: ['rules'] },
        { admin: ['users'] },
      ])

      useUser().user.value.permissions = []

      expect(keys(userMenu.value)).toEqual([{ general: ['rules'] }])
    })
  })

  describe('checkRoutePermission', () => {
    it.each([
      ['/api/admin/users', 'get', true],
      ['/api/admin/users', 'post', false],
      ['/api/admin/settings', 'get', false],
    ])('should allow %s %s: %s', (url, method, isAllowed) => {
      allowRoute('GET', '/api/admin/users')

      expect(usePermissions().checkRoutePermission(url, method)).toBe(isAllowed)
    })
  })

  describe('checkPermissionByRouteName', () => {
    it('should only allow the granted routes', () => {
      grantPermissions('usersEdit')
      const { checkPermissionByRouteName } = usePermissions()

      expect(checkPermissionByRouteName('usersEdit')).toBe(true)
      expect(checkPermissionByRouteName('usersDelete')).toBe(false)
    })
  })

  describe('checkIfRouteIsAllowed', () => {
    it.each([
      ['home', '/'],
      ['a page outside the menu', '/gaming/unknown'],
      ['a public page', '/general/rules'],
      ['an inactive public page', '/general/poll'],
    ])('should allow %s', (_, path) => {
      expect(usePermissions().checkIfRouteIsAllowed(path)).toBe(true)
    })

    it('should only allow a protected page with permission', () => {
      const { checkIfRouteIsAllowed } = usePermissions()

      expect(checkIfRouteIsAllowed('/admin/users')).toBe(false)

      allowRoute('GET', '/api/admin/users')

      expect(checkIfRouteIsAllowed('/admin/users')).toBe(true)
    })

    it('should only allow a page with a permission route name with that route', () => {
      allowRoute('GET', '/api/admin/settings')
      const { checkIfRouteIsAllowed } = usePermissions()

      expect(checkIfRouteIsAllowed('/admin/settings')).toBe(false)

      grantPermissions('settingsEdit')

      expect(checkIfRouteIsAllowed('/admin/settings')).toBe(true)
    })

    it('should check a page below a protected entry against that entry', () => {
      const { checkIfRouteIsAllowed } = usePermissions()

      expect(checkIfRouteIsAllowed('/admin/users/7')).toBe(false)
      expect(checkIfRouteIsAllowed('/admin/users/7/print')).toBe(false)

      allowRoute('GET', '/api/admin/users')

      expect(checkIfRouteIsAllowed('/admin/users/7')).toBe(true)
    })

    it('should match an entry only at a segment boundary', () => {
      expect(usePermissions().checkIfRouteIsAllowed('/admin/usersExport')).toBe(
        true,
      )
    })
  })
})
