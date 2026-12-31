import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import PermissionsRepository from '../db/repository/Permissions'
import setupFastify from '../../tests/setup/setupFastify'
import { ATTENDEE } from '../../tests/tournament/routeHarness'
import type { RequestUser } from '../fastify/plugins/authenticate/findRequestUser'
import canModerateChat from './general/chat/helper/canModerateChat'
import canModerateBoard from './general/board/helper/canModerateBoard'
import canHandleTickets from './general/help-desk/helper/canHandleTickets'
import canEditTournaments from './gaming/tournaments/helper/canEditTournaments'
import canManageFoodRun from './general/food-runs/helper/canManageFoodRun'
import requireHeldPermissions, {
  requireHeldGroup,
} from './admin/permission-groups/helper/requireHeldPermissions'

vi.mock('./admin/permission-groups/helper/getGrantablePermissions', () => ({
  default: () => [
    { name: 'boardModerate', area: 'general' },
    { name: 'chatModerate', area: 'general' },
  ],
}))

const db = {} as MySql2Database

const ADMIN_GROUP = 1
const VIEWED_GROUP = 5

const groupsHold = (
  held: Readonly<Partial<Record<number, readonly string[]>>>,
) => {
  vi.spyOn(
    PermissionsRepository.prototype,
    'findHeldRouteNames',
  ).mockImplementation(async (groupId) => [...(held[groupId] ?? [])])
  vi.spyOn(
    PermissionsRepository.prototype,
    'findRoutePermission',
  ).mockImplementation(async (groupId, routeName) =>
    held[groupId]?.includes(routeName)
      ? { id: 1, routeName, permissionGroupId: groupId }
      : null,
  )
}

const viewing = (isViewerSuper = false): RequestUser & typeof ATTENDEE => ({
  ...ATTENDEE,
  permissionGroupId: ADMIN_GROUP,
  isSuper: false,
  viewAs: {
    permissionGroupId: VIEWED_GROUP,
    name: 'attendees',
    isViewerSuper,
  },
})

const helpers = [
  {
    name: 'canModerateChat',
    permission: 'chatModerate',
    check: (user: typeof ATTENDEE) => canModerateChat(db, user),
  },
  {
    name: 'canModerateBoard',
    permission: 'boardModerate',
    check: (user: typeof ATTENDEE) => canModerateBoard(db, user),
  },
  {
    name: 'canHandleTickets',
    permission: 'helpDeskClaim',
    check: (user: typeof ATTENDEE) => canHandleTickets(db, user),
  },
  {
    name: 'canEditTournaments',
    permission: 'tournamentEdit',
    check: (user: typeof ATTENDEE) => canEditTournaments(db, user),
  },
  {
    name: 'canManageFoodRun',
    permission: 'foodRunsManage',
    check: (user: typeof ATTENDEE) => canManageFoodRun(db, user, null),
  },
] as const

describe('the permission helpers while viewing as a group', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe.each(helpers)('$name', ({ permission, check }) => {
    it('answers false when the group lacks the permission, though the admin holds it', async () => {
      groupsHold({ [ADMIN_GROUP]: [permission], [VIEWED_GROUP]: [] })
      await expect(check(viewing())).resolves.toBe(false)
    })

    it('answers false for a super user viewing a group that lacks it', async () => {
      groupsHold({ [VIEWED_GROUP]: [] })
      await expect(check(viewing(true))).resolves.toBe(false)
    })

    it('answers false when the group holds it and the admin does not', async () => {
      groupsHold({ [ADMIN_GROUP]: [], [VIEWED_GROUP]: [permission] })
      await expect(check(viewing())).resolves.toBe(false)
    })

    it('answers true when the group and the admin hold it', async () => {
      groupsHold({
        [ADMIN_GROUP]: [permission],
        [VIEWED_GROUP]: [permission],
      })
      await expect(check(viewing())).resolves.toBe(true)
    })

    it('answers true for a super user viewing a group that holds it', async () => {
      groupsHold({ [VIEWED_GROUP]: [permission] })
      await expect(check(viewing(true))).resolves.toBe(true)
    })
  })

  it('keeps the host of a food run managing it in a view', async () => {
    groupsHold({})
    await expect(
      canManageFoodRun(db, viewing(), ATTENDEE.userId),
    ).resolves.toBe(true)
  })

  describe('requireHeldPermissions', () => {
    it('refuses a permission the group lacks, though the admin holds it', async () => {
      groupsHold({
        [ADMIN_GROUP]: ['boardModerate'],
        [VIEWED_GROUP]: [],
      })
      const app = await setupFastify()
      await expect(
        requireHeldPermissions(
          app,
          { user: viewing() },
          ['boardModerate'],
          'x',
        ),
      ).rejects.toMatchObject({ code: 'permissionNotHeld' })
    })

    it('refuses a super user a permission the viewed group lacks', async () => {
      groupsHold({ [VIEWED_GROUP]: [] })
      const app = await setupFastify()
      await expect(
        requireHeldPermissions(
          app,
          { user: viewing(true) },
          ['boardModerate'],
          'x',
        ),
      ).rejects.toMatchObject({ code: 'permissionNotHeld' })
    })

    it('allows a permission the group and the admin hold', async () => {
      groupsHold({
        [ADMIN_GROUP]: ['boardModerate'],
        [VIEWED_GROUP]: ['boardModerate'],
      })
      const app = await setupFastify()
      await expect(
        requireHeldPermissions(
          app,
          { user: viewing() },
          ['boardModerate'],
          'x',
        ),
      ).resolves.toBeUndefined()
    })

    it('refuses a group whose permissions the view does not hold', async () => {
      groupsHold({
        [ADMIN_GROUP]: ['boardModerate'],
        [VIEWED_GROUP]: [],
        9: ['boardModerate'],
      })
      const app = await setupFastify()
      await expect(
        requireHeldGroup(app, { user: viewing() }, 9, 'x'),
      ).rejects.toMatchObject({ code: 'permissionNotHeld' })
    })

    it('still lets a super user without a view hand out anything', async () => {
      groupsHold({})
      const app = await setupFastify()
      await expect(
        requireHeldPermissions(
          app,
          { user: { ...ATTENDEE, isSuper: true } },
          ['boardModerate'],
          'x',
        ),
      ).resolves.toBeUndefined()
    })
  })
})
