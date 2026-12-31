import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import grantPermissions from '~~/tests/utils/grantPermissions'
import usePermissions from './usePermissions'
import type { MenuRoutes } from './useSettings'
import useUser from './useUser'
import setMenu from '~~/tests/utils/setMenu'

vi.mock('~/utils/getMenu')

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
        permissionRouteName: 'usersList',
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
        permissionRouteName: 'feedbackList',
        props: { to: '/admin/feedback' },
      },
    ],
  },
]

const keys = (entries: MenuRoutes[]): unknown[] =>
  entries.map((entry) =>
    entry.children ? { [entry.key]: keys(entry.children) } : entry.key,
  )

describe('usePermissions', () => {
  beforeEach(() => {
    setMenu(menu)
  })

  describe('userMenu', () => {
    it('should only show the active public pages to guests', () => {
      const { userMenu } = usePermissions()

      expect(keys(userMenu.value)).toEqual([{ general: ['rules'] }])
    })

    it('should show the pages whose permission the user holds', () => {
      grantPermissions('usersList')

      const { userMenu } = usePermissions()

      expect(keys(userMenu.value)).toEqual([
        { general: ['rules'] },
        { admin: ['users'] },
      ])
    })

    it('should show a page only with its permission route name', () => {
      grantPermissions('usersEdit')
      const { userMenu } = usePermissions()

      expect(keys(userMenu.value)).toEqual([{ general: ['rules'] }])

      grantPermissions('settingsEdit')

      expect(keys(userMenu.value)).toEqual([
        { general: ['rules'] },
        { admin: ['settings'] },
      ])
    })

    it('should hide inactive pages even with permission', () => {
      grantPermissions('feedbackList')

      const { userMenu } = usePermissions()

      expect(keys(userMenu.value)).toEqual([{ general: ['rules'] }])
    })

    // A group that needs no permission itself, whose only active child is gated: the spread of the entry kept the
    // unfiltered children, switched-off pages included
    it('should drop a group the user may see none of the children of', () => {
      setMenu([
        {
          id: 1,
          key: 'party',
          isActive: true,
          children: [
            {
              id: 2,
              key: 'duty',
              isActive: true,
              needPermission: true,
              permissionRouteName: 'dutyList',
              props: { to: '/general/duty' },
            },
            {
              id: 3,
              key: 'poll',
              isActive: false,
              props: { to: '/general/poll' },
            },
          ],
        },
        { id: 4, key: 'home', isActive: true, props: { to: '/home' } },
      ])
      const { userMenu } = usePermissions()

      expect(keys(userMenu.value)).toEqual(['home'])

      grantPermissions('dutyList')

      expect(keys(userMenu.value)).toEqual([{ party: ['duty'] }, 'home'])
    })

    // The sidebar reads an entry with children as a heading, so a page whose children are all hidden has to lose them
    // to stay a link
    it('should keep a group that is a page of its own as a link without children', () => {
      setMenu([
        {
          id: 1,
          key: 'party',
          isActive: true,
          props: { to: '/general/party' },
          children: [
            {
              id: 2,
              key: 'duty',
              isActive: true,
              needPermission: true,
              permissionRouteName: 'dutyList',
              props: { to: '/general/duty' },
            },
          ],
        },
      ])
      const { userMenu } = usePermissions()

      expect(keys(userMenu.value)).toEqual(['party'])

      grantPermissions('dutyList')

      expect(keys(userMenu.value)).toEqual([{ party: ['duty'] }])
    })

    it('should update the menu after login', async () => {
      const { userMenu } = usePermissions()
      const { user } = useUser()

      user.value.permissions = ['usersList']
      user.value.isLoggedIn = true
      await nextTick()

      expect(keys(userMenu.value)).toEqual([
        { general: ['rules'] },
        { admin: ['users'] },
      ])
    })

    // an admin who changes the user's group, which checkUser then loads
    it('should follow a change of the permissions while logged in', () => {
      grantPermissions('usersList')
      const { userMenu } = usePermissions()
      expect(keys(userMenu.value)).toEqual([
        { general: ['rules'] },
        { admin: ['users'] },
      ])

      useUser().user.value.permissions = []

      expect(keys(userMenu.value)).toEqual([{ general: ['rules'] }])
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
    ])('should allow %s', (_, path) => {
      expect(usePermissions().checkIfRouteIsAllowed(path)).toBe(true)
    })

    it('should refuse a page switched off in the menu, also with its permission', () => {
      grantPermissions('feedbackList')
      const { checkIfRouteIsAllowed } = usePermissions()

      expect(checkIfRouteIsAllowed('/general/poll')).toBe(false)
      expect(checkIfRouteIsAllowed('/admin/feedback')).toBe(false)
    })

    it('should refuse a page whose parent is switched off', () => {
      setMenu([{ ...menu[0], isActive: false }])

      expect(usePermissions().checkIfRouteIsAllowed('/general/rules')).toBe(
        false,
      )
    })

    // Vue Router matches whatever the case
    it('should check a path in another case against its entry', () => {
      const { checkIfRouteIsAllowed } = usePermissions()

      expect(checkIfRouteIsAllowed('/Admin/Users')).toBe(false)
      expect(checkIfRouteIsAllowed('/ADMIN/users/7')).toBe(false)

      grantPermissions('usersList')

      expect(checkIfRouteIsAllowed('/Admin/Users')).toBe(true)
    })

    it('should only allow a protected page with permission', () => {
      const { checkIfRouteIsAllowed } = usePermissions()

      expect(checkIfRouteIsAllowed('/admin/users')).toBe(false)

      grantPermissions('usersList')

      expect(checkIfRouteIsAllowed('/admin/users')).toBe(true)
    })

    it('should only allow a page with its permission route name', () => {
      grantPermissions('usersEdit')
      const { checkIfRouteIsAllowed } = usePermissions()

      expect(checkIfRouteIsAllowed('/admin/settings')).toBe(false)

      grantPermissions('settingsEdit')

      expect(checkIfRouteIsAllowed('/admin/settings')).toBe(true)
    })

    it('should check a page below a protected entry against that entry', () => {
      const { checkIfRouteIsAllowed } = usePermissions()

      expect(checkIfRouteIsAllowed('/admin/users/7')).toBe(false)
      expect(checkIfRouteIsAllowed('/admin/users/7/print')).toBe(false)

      grantPermissions('usersList')

      expect(checkIfRouteIsAllowed('/admin/users/7')).toBe(true)
    })

    it('should match an entry only at a segment boundary', () => {
      expect(usePermissions().checkIfRouteIsAllowed('/admin/usersExport')).toBe(
        true,
      )
    })
  })

  describe('checkRouteAccess', () => {
    it.each([
      ['/', 'allowed'],
      ['/gaming/unknown', 'allowed'],
      ['/general/rules', 'allowed'],
      ['/general/poll', 'off'],
      ['/admin/users', 'denied'],
    ])('should answer %s with %s for a guest', (path, access) => {
      expect(usePermissions().checkRouteAccess(path)).toBe(access)
    })

    it('should tell a page switched off apart from one without permission, also when the user holds it', () => {
      grantPermissions('feedbackList', 'usersList')
      const { checkRouteAccess } = usePermissions()

      expect(checkRouteAccess('/admin/feedback')).toBe('off')
      expect(checkRouteAccess('/admin/users')).toBe('allowed')
    })
  })
})
