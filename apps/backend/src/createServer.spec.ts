import { afterAll, beforeAll, it, describe, expect, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import type { ListPermissionGroupsPayloadSchema } from '@repo/shared/src/api/admin/permissionGroups/listPermissionGroups.schema'
import { and, eq } from 'drizzle-orm'
import permissionsTable from './db/schema/permissions'
import createServer from './createServer'
import usersTable from './db/schema/users'
import gamesTable from './db/schema/independent/games'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import GameSearchRepository from './db/repository/GameSearch'
import AnnouncementsRepository from './db/repository/Announcements'
import GamedigGameServerPoll from './helper/GamedigGameServerPoll'
import GameServersRepository from './db/repository/GameServers'
import GameSearchCloser from './helper/GameSearchCloser'
import AuditLogPruner from './helper/AuditLogPruner'
import MarkupImageSweeper from './helper/MarkupImageSweeper'
import StorageWatcher from './helper/StorageWatcher'
import TimetableReminder from './helper/TimetableReminder'
import ShopReopener from './helper/ShopReopener'
import HelpDeskReminder from './helper/HelpDeskReminder'
import DutyShiftReminder from './helper/DutyShiftReminder'
import AnnouncementScheduler from './helper/AnnouncementScheduler'
import ScheduledAnnouncementsRepository from './db/repository/ScheduledAnnouncements'
import TimetableRemindersRepository from './db/repository/TimetableReminders'
import { STAFF_PERMISSION_GROUP_NAMES } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import { predefinedGrants } from './db/seeds/predefinedPermissionGroups'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import Notifier from './services/notifications/Notifier'
import { NotificationKey } from './services/notifications/messages'
import { SCREEN_ROUTES } from '@repo/shared/src/api/screenRoutes'
import bcrypt from 'bcrypt'
import type { AuditLogTable } from './db/schema/auditLog'
import AuditLogTestRepository from '../tests/db/repositories/AuditLogTest'
import { getSessionEpoch } from './fastify/plugins/authenticate/sessionEpoch'
import type { ErrorBody } from '~/tests/utils/errorBody'
import type { DutyUsersPayloadSchema } from '@repo/shared/src/api/general/duty/dutyUsers.schema'
import type { PartyRecapLivePayload } from '@repo/shared/src/api/general/parties/partyRecapLive.schema'

// The permission routes that write and opt out of the audit log with `config.audit: false`. A new one is added here
// together with its reason, such as a call that runs often and that no one starts by hand.
const AUDIT_OPT_OUTS: string[] = [
  // the row would be written after the delete with the real name
  'profileDelete',
  // private messages are no admin record
  'chatWrite',
  'chatList',
  // who blocks whom is private
  'chatBlocks',
  // which games someone follows is private
  'gameFollow',
]

describe('server health', () => {
  // boots the whole server with every migration, which takes its time while the other specs run
  it('should answer the health check with 200', async () => {
    const app = await createServer()
    try {
      const response = await app.inject({
        method: 'GET',
        url: '/.well-known/server-health',
      })

      expect(response.statusCode).toBe(200)
    } finally {
      await app.close()
    }
  }, 30_000)
})

describe('routes', () => {
  let app: Awaited<ReturnType<typeof createServer>>

  beforeAll(async () => {
    app = await createServer()
    // the seed has the admin replace its password before anything else, these requests come after that
    await app.db
      .update(usersTable)
      .set({ mustChangePassword: false })
      .where(eq(usersTable.username, 'admin'))
      .execute()
  })

  afterAll(async () => {
    await app.close()
  })

  const adminCookie = () => ({
    [app.config.APP_STATIC.jwt.cookieName]: app.jwt.sign(
      {
        userId: 1,
        username: 'admin',
        permissionGroupId: 1,
        isSuper: true,
        sessionEpoch: getSessionEpoch(),
      },
      { expiresIn: '1h' },
    ),
  })

  // a user of the seeded user group by default, which the status check of the authentication hook finds in the
  // database
  const createAttendee = async (permissionGroupId = 2) => {
    const username = `attendee-${Date.now()}-${Math.floor(Math.random() * 1000)}`
    const result = await app.db
      .insert(usersTable)
      .values({
        username,
        password: 'somePassword',
        status: UserStatus.ACTIVE,
        isSuper: false,
        permissionGroupId,
      })
      .execute()
    return {
      id: result[0].insertId,
      cookies: {
        [app.config.APP_STATIC.jwt.cookieName]: app.jwt.sign(
          {
            userId: result[0].insertId,
            username,
            permissionGroupId,
            isSuper: false,
            sessionEpoch: getSessionEpoch(),
          },
          { expiresIn: '1h' },
        ),
      },
    }
  }
  const attendeeCookie = async (permissionGroupId = 2) =>
    (await createAttendee(permissionGroupId)).cookies

  // The live updates go out in a batch a second later. A spec whose route sends a topic waits for it, so it neither
  // reaches the live update specs below nor goes unchecked.
  const nextLiveUpdate = async () => {
    const socket = await app.injectWS('/api/live-updates')
    return new Promise<unknown>((resolve) => {
      socket.once('message', (data) => {
        resolve(JSON.parse((data as Buffer).toString()))
        socket.terminate()
      })
    })
  }

  // the frontend calls these urls, see composables/pages/gaming/usePlaying.ts
  it.each([
    ['GET', '/api/gaming/playing/games'],
    ['DELETE', '/api/gaming/playing/:gamedigId'],
  ] as const)('should serve %s %s', (method, url) => {
    expect(app.hasRoute({ method, url })).toBe(true)
  })

  // the big screen runs logged out, so a permission on one of its routes would leave a panel empty for good
  it.each(SCREEN_ROUTES)(
    'should serve GET %s of the big screen without a permission',
    (url) => {
      const route = app.routes
        .get(`/api${url}`)
        ?.find((options) => [options.method].flat().includes('GET'))

      expect(route?.config).toEqual(
        expect.objectContaining({ isPermissionNeeded: false }),
      )
    },
  )

  it('audits every write of a permission route', () => {
    const unaudited: string[] = []
    for (const routes of app.routes.values()) {
      for (const { method, config } of routes) {
        const isWrite = [method].flat().some((m) => m !== 'GET' && m !== 'HEAD')
        if (
          config?.isPermissionNeeded &&
          isWrite &&
          config.audit === false &&
          !AUDIT_OPT_OUTS.includes(config.name)
        ) {
          unaudited.push(config.name)
        }
      }
    }

    expect(unaudited).toEqual([])
  })

  // The notifier builds its repositories when it is registered, so it has to come after the database; the specs of the
  // routes and helpers mock it, so only the real server shows a notifier without one
  it('stores a notification through the notifier of the server', async () => {
    const announcements = new AnnouncementsRepository(app.db)

    const isStored = await app.notifier.notify(
      [1],
      NotificationKey.SIGN_UP_APPROVED,
    )

    expect(isStored).toBe(true)
    const [stored] = await announcements.findNewest(null, 1, 1)
    expect(stored).toMatchObject({ personal: true })
    await announcements.remove(stored.id)
  })

  describe('audit log', () => {
    const auditLog = () => new AuditLogTestRepository(app.db)

    it('an own password change writes an attendee row without the passwords', async () => {
      await auditLog().deleteAll()
      const { id, cookies } = await createAttendee()
      const password = await bcrypt.hash('old-password-1', 4)
      await app.db
        .update(usersTable)
        .set({ password })
        .where(eq(usersTable.id, id))
        .execute()

      const response = await app.inject({
        method: 'PUT',
        url: '/api/profile/password',
        cookies,
        payload: {
          currentPassword: 'old-password-1',
          newPassword: 'brand-new-password-2',
        },
      })

      expect(response.statusCode).toBe(200)
      let rows: AuditLogTable[] = []
      await vi.waitFor(async () => {
        rows = (await auditLog().find({ routeName: 'profileUpdate' }, 10))
          .entries
        expect(rows).toHaveLength(1)
      })
      expect(rows[0]).toMatchObject({
        routeName: 'profileUpdate',
        scope: 'attendee',
      })
      expect(rows[0].change).toContain('[redacted]')
      expect(rows[0].change).not.toContain('old-password-1')
      expect(rows[0].change).not.toContain('brand-new-password-2')
    })

    it("an admin's balance booking writes a staff row with the balance from and to", async () => {
      await auditLog().deleteAll()
      const { id } = await createAttendee()
      const liveUpdate = nextLiveUpdate()

      const response = await app.inject({
        method: 'POST',
        url: `/api/admin/orders/balance/${id}/transactions`,
        cookies: adminCookie(),
        payload: { kind: 'topUp', amount: 500 },
      })

      expect(response.statusCode).toBe(200)
      await liveUpdate
      let rows: AuditLogTable[] = []
      await vi.waitFor(async () => {
        rows = (await auditLog().find({ routeName: 'ordersBalanceEdit' }, 10))
          .entries
        expect(rows).toHaveLength(1)
      })
      expect(rows[0]).toMatchObject({
        routeName: 'ordersBalanceEdit',
        scope: 'staff',
        targetId: id,
      })
      expect(JSON.parse(rows[0].change ?? '{}')).toMatchObject({
        balance: { from: 0, to: 500 },
      })
    })
  })

  describe('permission groups', () => {
    const listPermissionGroups = async (): Promise<
      ListPermissionGroupsPayloadSchema & { statusCode: number }
    > => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/admin/permission-groups',
        cookies: adminCookie(),
      })
      return {
        ...response.json<ListPermissionGroupsPayloadSchema>(),
        statusCode: response.statusCode,
      }
    }

    it('should offer the permissions of every route that needs one', async () => {
      const { statusCode, permissionGroups, grantablePermissions } =
        await listPermissionGroups()

      expect(statusCode).toBe(200)
      expect(grantablePermissions).toContainEqual({
        name: 'permissionGroupsEdit',
        method: 'PUT',
        url: '/api/admin/permission-groups/:id',
        area: 'adminPermissionGroups',
      })
      expect(grantablePermissions).toContainEqual({
        name: 'pollVote',
        method: 'POST',
        url: '/api/general/poll/:id/vote',
        area: 'generalPoll',
      })
      const grantableNames = grantablePermissions.map(
        (permission) => permission.name,
      )
      // a public route
      expect(grantableNames).not.toContain('typeList')
      expect(grantablePermissions).toContainEqual({
        name: 'profileUpdate',
        method: 'PUT',
        url: '/api/profile/password',
        area: 'profile',
      })
      expect(permissionGroups).toContainEqual(
        expect.objectContaining({
          name: 'user',
          routeNames: expect.arrayContaining([
            'pollVote',
            'profileUpdate',
          ]) as unknown,
        }),
      )
    })

    const heldBy = (
      groups: ListPermissionGroupsPayloadSchema['permissionGroups'],
      name: string,
    ) => groups.find((group) => group.name === name)?.routeNames ?? []

    it('should seed the predefined groups in order', async () => {
      const { permissionGroups } = await listPermissionGroups()

      expect(
        permissionGroups
          .slice()
          .sort((a, b) => a.id - b.id)
          .slice(0, 8)
          .map((group) => group.name),
      ).toEqual([
        'admin',
        'user',
        'orga',
        'content',
        'tournaments',
        'orders',
        'entrance',
        'servers',
      ])
    })

    it('should seed each predefined group with its permissions', async () => {
      const { permissionGroups } = await listPermissionGroups()

      expect(heldBy(permissionGroups, 'tournaments')).toContain(
        'tournamentCreate',
      )
      expect(heldBy(permissionGroups, 'entrance')).toContain('attendanceUpdate')
      expect(heldBy(permissionGroups, 'servers').sort()).toEqual([
        'gameServerCreate',
        'gameServerDelete',
        'gameServerEdit',
      ])
      expect(heldBy(permissionGroups, 'admin')).toEqual(
        expect.arrayContaining(['settingsEdit', 'tournamentCreate']),
      )
    })

    it('should hold every grantable permission in the user or the admin group', async () => {
      const { permissionGroups, grantablePermissions } =
        await listPermissionGroups()
      const held = new Set([
        ...heldBy(permissionGroups, 'user'),
        ...heldBy(permissionGroups, 'admin'),
      ])

      expect(
        grantablePermissions
          .map((permission) => permission.name)
          .filter((name) => !held.has(name)),
      ).toEqual([])
    })

    it('should map only permissions that belong to a route', async () => {
      const { grantablePermissions } = await listPermissionGroups()
      const grantable = new Set(
        grantablePermissions.map((permission) => permission.name),
      )

      expect(
        predefinedGrants()
          .map((grant) => grant.routeName)
          .filter((name) => !grantable.has(name)),
      ).toEqual([])
    })

    it('should give no staff group a permission of the user group', async () => {
      const { permissionGroups } = await listPermissionGroups()
      const user = new Set(heldBy(permissionGroups, 'user'))

      for (const name of STAFF_PERMISSION_GROUP_NAMES) {
        expect(
          heldBy(permissionGroups, name).filter((n) => user.has(n)),
        ).toEqual([])
      }
    })

    const groupIdOf = async (name: string) => {
      const { permissionGroups } = await listPermissionGroups()
      return permissionGroups.find((group) => group.name === name)!.id
    }

    it('should let orga add a question to the FAQ without letting it edit the texts', async () => {
      const orga = await groupIdOf('orga')
      const question = {
        language: 'en',
        question: 'Where is the toilet?',
        answer: 'Behind the stage.',
      }

      const liveUpdate = nextLiveUpdate()
      const asOrgaCookies = await attendeeCookie(orga)
      const asOrga = await app.inject({
        method: 'POST',
        url: '/api/markup/faq/questions',
        cookies: asOrgaCookies,
        payload: question,
      })
      const asAttendeeCookies = await attendeeCookie(2)
      const asAttendee = await app.inject({
        method: 'POST',
        url: '/api/markup/faq/questions',
        cookies: asAttendeeCookies,
        payload: question,
      })
      const editCookies = await attendeeCookie(orga)
      const edit = await app.inject({
        method: 'PUT',
        url: '/api/markup/1',
        cookies: editCookies,
        payload: { name: 'faq', language: 'en', content: '' },
      })

      expect(asOrga.statusCode).toBe(200)
      expect(asAttendee.statusCode).toBe(403)
      expect(edit.statusCode).toBe(403)
      expect(await liveUpdate).toEqual({ type: 'topics', topics: ['markup'] })
    })

    it('refuses a caller without ordersAdminSell with 403', async () => {
      const orders = await groupIdOf('orders')
      const url = '/api/admin/orders/counter/open'
      const open = { isClosed: false, reason: '', reopensAt: null }

      const liveUpdate = nextLiveUpdate()
      const asAttendeeCookies = await attendeeCookie(2)
      const asAttendee = await app.inject({
        method: 'PUT',
        url,
        cookies: asAttendeeCookies,
        payload: open,
      })
      const asOrdersCookies = await attendeeCookie(orders)
      const asOrders = await app.inject({
        method: 'PUT',
        url,
        cookies: asOrdersCookies,
        payload: open,
      })

      expect(asAttendee.statusCode).toBe(403)
      expect(asOrders.statusCode).toBe(200)
      // the sent update must not leak into the next spec's listener
      expect(await liveUpdate).toEqual({
        type: 'topics',
        topics: ['orders', 'settings'],
      })
    })

    it('refuses a user without settingsEdit with 403 on the screen panels', async () => {
      const admin = await groupIdOf('admin')
      const panel = {
        title: 'Wi-Fi',
        markup: 'SSID LanLoft',
        showFrom: null,
        showUntil: null,
      }

      const created = nextLiveUpdate()
      const asAttendeeCookies = await attendeeCookie(2)
      const asAttendee = await app.inject({
        method: 'POST',
        url: '/api/admin/screen/panels',
        cookies: asAttendeeCookies,
        payload: panel,
      })
      const asAdminCookies = await attendeeCookie(admin)
      const asAdmin = await app.inject({
        method: 'POST',
        url: '/api/admin/screen/panels',
        cookies: asAdminCookies,
        payload: panel,
      })

      expect(asAttendee.statusCode).toBe(403)
      expect(asAdmin.statusCode).toBe(200)
      expect(await created).toEqual({
        type: 'topics',
        topics: ['screenPanels'],
      })

      const { id } = asAdmin.json<{ id: number }>()
      const listAsAttendeeCookies = await attendeeCookie(2)
      const listAsAttendee = await app.inject({
        method: 'GET',
        url: '/api/admin/screen/panels',
        cookies: listAsAttendeeCookies,
      })
      const listAsAdminCookies = await attendeeCookie(admin)
      const listAsAdmin = await app.inject({
        method: 'GET',
        url: '/api/admin/screen/panels',
        cookies: listAsAdminCookies,
      })
      const publicList = await app.inject({
        method: 'GET',
        url: '/api/general/screen/panels',
      })

      expect(listAsAttendee.statusCode).toBe(403)
      expect(
        listAsAdmin
          .json<{ panels: { id: number }[] }>()
          .panels.map((entry) => entry.id),
      ).toContain(id)
      // the setting does not name the new panel yet, so a guest can't read the draft
      expect(
        publicList
          .json<{ panels: { id: number }[] }>()
          .panels.map((entry) => entry.id),
      ).not.toContain(id)

      const removed = nextLiveUpdate()
      const removeAsAttendeeCookies = await attendeeCookie(2)
      const removeAsAttendee = await app.inject({
        method: 'DELETE',
        url: `/api/admin/screen/panels/${id}`,
        cookies: removeAsAttendeeCookies,
      })
      const removeAsAdminCookies = await attendeeCookie(admin)
      const removeAsAdmin = await app.inject({
        method: 'DELETE',
        url: `/api/admin/screen/panels/${id}`,
        cookies: removeAsAdminCookies,
      })
      const list = await app.inject({
        method: 'GET',
        url: '/api/general/screen/panels',
      })

      expect(removeAsAttendee.statusCode).toBe(403)
      expect(removeAsAdmin.statusCode).toBe(200)
      expect(await removed).toEqual({
        type: 'topics',
        topics: ['screenPanels', 'settings'],
      })
      // the screen reads the list without a session
      expect(list.statusCode).toBe(200)
    })

    it('refuses a user without downloadsEdit with 403 on the download categories', async () => {
      const content = await groupIdOf('content')
      const url = '/api/admin/download-categories'

      const asAttendeeCookies = await attendeeCookie(2)
      const asAttendee = await app.inject({
        method: 'GET',
        url,
        cookies: asAttendeeCookies,
      })
      const asContentCookies = await attendeeCookie(content)
      const asContent = await app.inject({
        method: 'GET',
        url,
        cookies: asContentCookies,
      })

      expect(asAttendee.statusCode).toBe(403)
      expect(asContent.statusCode).toBe(200)
    })

    it('should let a tournaments member create a tournament and keep the attendee permissions', async () => {
      const gameName = `Game ${Date.now()}`
      await app.db.insert(gamesTable).values({ name: gameName }).execute()
      const tournament = {
        name: 'LAN Cup',
        gameName,
        mode: TournamentMode.SINGLE_ELIMINATION,
        startsAt: '2030-11-22T14:00:00.000Z',
        teamSize: 1,
        minTeamSize: 1,
        maxTeams: 16,
        description: '',
        rules: '',
        settings: { bestOf: 3 },
      }
      const create = async (permissionGroupId: number) => {
        const cookies = await attendeeCookie(permissionGroupId)
        return app.inject({
          method: 'POST',
          url: '/api/gaming/tournaments',
          cookies,
          payload: tournament,
        })
      }

      const liveUpdate = nextLiveUpdate()
      const asMember = await create(await groupIdOf('tournaments'))
      const asAttendee = await create(2)
      const boardCookies = await attendeeCookie(await groupIdOf('tournaments'))
      const board = await app.inject({
        method: 'GET',
        url: '/api/general/board',
        cookies: boardCookies,
      })

      expect(asMember.statusCode).toBe(200)
      expect(asAttendee.statusCode).toBe(403)
      expect(board.statusCode).toBe(200)
      expect(await liveUpdate).toEqual({
        type: 'topics',
        topics: ['tournaments'],
      })
    })

    // The static `templates` segment sits next to the `/:id` of the tournament details
    it('should let a tournaments member manage the templates, and refuse an attendee with 403', async () => {
      const name = `Template ${Date.now()}`
      const template = {
        name,
        gameName: null,
        mode: TournamentMode.SINGLE_ELIMINATION,
        teamSize: 1,
        minTeamSize: 1,
        maxTeams: null,
        description: '',
        rules: '',
        settings: { bestOf: 3 },
        startOffsetMinutes: 60,
      }
      const memberCookies = await attendeeCookie(await groupIdOf('tournaments'))
      const attendeeCookies = await attendeeCookie(2)

      const created = await app.inject({
        method: 'POST',
        url: '/api/gaming/tournaments/templates',
        cookies: memberCookies,
        payload: template,
      })
      const { id } = created.json<{ id: number }>()
      const listed = await app.inject({
        method: 'GET',
        url: '/api/gaming/tournaments/templates',
        cookies: memberCookies,
      })
      const renamed = await app.inject({
        method: 'PUT',
        url: `/api/gaming/tournaments/templates/${id}`,
        cookies: memberCookies,
        payload: { ...template, name: `${name} renamed` },
      })
      const attendeeList = await app.inject({
        method: 'GET',
        url: '/api/gaming/tournaments/templates',
        cookies: attendeeCookies,
      })
      const attendeeCreate = await app.inject({
        method: 'POST',
        url: '/api/gaming/tournaments/templates',
        cookies: attendeeCookies,
        payload: template,
      })
      const attendeeRemove = await app.inject({
        method: 'DELETE',
        url: `/api/gaming/tournaments/templates/${id}`,
        cookies: attendeeCookies,
      })
      const removed = await app.inject({
        method: 'DELETE',
        url: `/api/gaming/tournaments/templates/${id}`,
        cookies: memberCookies,
      })

      expect(created.statusCode).toBe(200)
      expect(listed.statusCode).toBe(200)
      expect(listed.json<{ id: number }[]>().map((row) => row.id)).toContain(id)
      expect(renamed.statusCode).toBe(200)
      expect(attendeeList.statusCode).toBe(403)
      expect(attendeeCreate.statusCode).toBe(403)
      expect(attendeeRemove.statusCode).toBe(403)
      expect(removed.statusCode).toBe(200)
    })

    it('should let the entrance desk approve users but not create them', async () => {
      const entrance = await groupIdOf('entrance')
      const pending = await app.db
        .insert(usersTable)
        .values({
          username: `pending-${Date.now()}`,
          password: 'somePassword',
          status: UserStatus.REGISTERED,
          isSuper: false,
          permissionGroupId: 2,
        })
        .execute()

      const liveUpdate = nextLiveUpdate()
      const approveCookies = await attendeeCookie(entrance)
      const approve = await app.inject({
        method: 'POST',
        url: '/api/admin/users/approve',
        cookies: approveCookies,
        payload: { userIds: [pending[0].insertId] },
      })
      const createCookies = await attendeeCookie(entrance)
      const create = await app.inject({
        method: 'POST',
        url: '/api/admin/users',
        cookies: createCookies,
        payload: {
          username: `new-${Date.now()}`,
          password: 'secret-password',
          status: UserStatus.ACTIVE,
          permissionGroupId: 2,
          mustChangePassword: true,
        },
      })

      expect(approve.statusCode).toBe(200)
      expect(approve.json()).toEqual({ approved: [pending[0].insertId] })
      expect(create.statusCode).toBe(403)
      // the announcements for the notification that tells the approved user
      expect(await liveUpdate).toEqual({
        type: 'topics',
        topics: ['announcements', 'attendees', 'users'],
      })
    })

    // boardModerate names no route, the board routes list it as a permission their handlers check
    it('should grant boardModerate through a group, whose members then moderate the board', async () => {
      const { grantablePermissions } = await listPermissionGroups()
      expect(grantablePermissions).toContainEqual(
        expect.objectContaining({
          name: 'boardModerate',
          area: 'generalBoard',
        }),
      )

      // creating the group sends its own topic, so wait for that batch before the board post is watched
      const groupUpdate = nextLiveUpdate()
      const group = await app.inject({
        method: 'POST',
        url: '/api/admin/permission-groups',
        cookies: adminCookie(),
        payload: {
          name: `Moderators ${Date.now()}`,
          routeNames: ['boardDelete', 'boardModerate'],
        },
      })
      expect(group.statusCode).toBe(200)
      expect(await groupUpdate).toEqual({
        type: 'topics',
        topics: ['permissionGroups'],
      })

      const liveUpdate = nextLiveUpdate()
      const postCookies = await attendeeCookie()
      const post = await app.inject({
        method: 'POST',
        url: '/api/general/board',
        cookies: postCookies,
        payload: { kind: BoardPostKind.FOUND, title: 'Headset', body: '' },
      })
      expect(post.statusCode).toBe(200)
      const url = `/api/general/board/${post.json<{ id: number }>().id}`

      // another attendee may not remove it, a member of the new group may
      const asAttendeeCookies = await attendeeCookie()
      const asAttendee = await app.inject({
        method: 'DELETE',
        url,
        cookies: asAttendeeCookies,
      })
      const asModeratorCookies = await attendeeCookie(
        group.json<{ id: number }>().id,
      )
      const asModerator = await app.inject({
        method: 'DELETE',
        url,
        cookies: asModeratorCookies,
      })

      expect(asAttendee.statusCode).toBe(403)
      expect(asModerator.statusCode).toBe(200)
      expect(await liveUpdate).toEqual({ type: 'topics', topics: ['board'] })
    })

    // the admin page shows the name of a permission or an area when it has no label, a new route gets one here
    it.each(['de', 'en'])(
      'should have a label in %s for every permission and its area',
      async (language) => {
        const locale = JSON.parse(
          fs.readFileSync(
            path.join(
              __dirname,
              `../../frontend/i18n/locales/${language}.json`,
            ),
            'utf8',
          ),
        ) as {
          pages: {
            permissionGroups: {
              permissions: Record<string, string>
              areas: Record<string, string>
            }
          }
        }
        const labels = locale.pages.permissionGroups
        const { grantablePermissions } = await listPermissionGroups()

        const unlabeled = grantablePermissions.flatMap(({ name, area }) => [
          ...(labels.permissions[name] ? [] : [`permissions.${name}`]),
          ...(labels.areas[area] ? [] : [`areas.${area}`]),
        ])
        expect([...new Set(unlabeled)]).toEqual([])
      },
    )
  })

  describe('audit log list', () => {
    it('auditLogList is refused for group 2 (403)', async () => {
      const responseCookies = await attendeeCookie()
      const response = await app.inject({
        method: 'GET',
        url: '/api/admin/audit-log',
        cookies: responseCookies,
      })

      expect(response.statusCode).toBe(403)
      // the route exists, so the 403 is the permission and not a missing route
      const asAdmin = await app.inject({
        method: 'GET',
        url: '/api/admin/audit-log',
        cookies: adminCookie(),
      })
      expect(asAdmin.statusCode).toBe(200)
      expect(asAdmin.json()).toHaveProperty('entries')
    })

    it('the admin group holds auditLogList', async () => {
      const rows = await app.db
        .select()
        .from(permissionsTable)
        .where(
          and(
            eq(permissionsTable.routeName, 'auditLogList'),
            eq(permissionsTable.permissionGroupId, 1),
          ),
        )
        .execute()

      expect(rows).toHaveLength(1)
    })
  })

  describe('board', () => {
    it('should let attendees post, edit and lend, keep a loan in sight and tell the clients', async () => {
      const owner = await createAttendee()
      const borrower = await createAttendee()
      const liveUpdate = nextLiveUpdate()

      const post = await app.inject({
        method: 'POST',
        url: '/api/general/board',
        cookies: owner.cookies,
        payload: { kind: BoardPostKind.LEND, title: 'Spare mouse', body: '' },
      })
      expect(post.statusCode).toBe(200)
      const url = `/api/general/board/${post.json<{ id: number }>().id}`
      const edit = (cookies: Record<string, string>, kind: BoardPostKind) =>
        app.inject({
          method: 'PUT',
          url,
          cookies,
          payload: { kind, title: 'Spare mouse', body: '', resolved: false },
        })

      // only the owner edits the post
      expect(
        (await edit(borrower.cookies, BoardPostKind.LEND)).statusCode,
      ).toBe(403)
      const lend = await app.inject({
        method: 'PUT',
        url: `${url}/lend`,
        cookies: owner.cookies,
        payload: { borrowerUserId: borrower.id },
      })
      expect(lend.statusCode).toBe(200)

      // the lent thing keeps its post until it is returned
      const kindChange = await edit(owner.cookies, BoardPostKind.FOUND)
      expect(kindChange.statusCode).toBe(400)
      expect(kindChange.json<ErrorBody>().code).toBe('boardLoanActive')
      expect((await edit(owner.cookies, BoardPostKind.LEND)).statusCode).toBe(
        200,
      )

      expect(await liveUpdate).toEqual({ type: 'topics', topics: ['board'] })
    })
  })

  describe('duty rota', () => {
    const shift = {
      title: 'Entrance desk',
      userId: null,
      start: '2031-06-15T10:00:00.000Z',
      end: '2031-06-15T12:00:00.000Z',
      note: '',
    }

    it('create needs dutyCreate (403 for group 2)', async () => {
      const responseCookies = await attendeeCookie()
      const response = await app.inject({
        method: 'POST',
        url: '/api/general/duty',
        cookies: responseCookies,
        payload: shift,
      })

      expect(response.statusCode).toBe(403)
    })

    it('should let an attendee view the rota but not edit or delete it', async () => {
      const cookies = await attendeeCookie()

      const list = await app.inject({
        method: 'GET',
        url: '/api/general/duty',
        cookies,
      })
      const edit = await app.inject({
        method: 'PUT',
        url: '/api/general/duty/1',
        cookies,
        payload: shift,
      })
      const remove = await app.inject({
        method: 'DELETE',
        url: '/api/general/duty/1',
        cookies,
      })

      expect(list.statusCode).toBe(200)
      expect(edit.statusCode).toBe(403)
      expect(remove.statusCode).toBe(403)
    })

    it('lets an attendee save the availability but refuses a user without dutyAvailabilityEdit with 403', async () => {
      const payload = { ranges: [], preferences: '' }
      const save = async (cookies: Record<string, string>) =>
        app.inject({
          method: 'PUT',
          url: '/api/general/duty/availability',
          cookies,
          payload,
        })
      const cookies = await attendeeCookie()
      const liveUpdate = nextLiveUpdate()

      const allowed = await save(cookies)
      // the attendee group holds the permission for every user, so the group's rows go for this check only
      await app.db
        .delete(permissionsTable)
        .where(eq(permissionsTable.routeName, 'dutyAvailabilityEdit'))
        .execute()
      try {
        const refused = await save(cookies)

        expect(refused.statusCode).toBe(403)
      } finally {
        await app.db
          .insert(permissionsTable)
          .values({ routeName: 'dutyAvailabilityEdit', permissionGroupId: 2 })
          .execute()
      }

      expect(allowed.statusCode).toBe(200)
      expect(await liveUpdate).toEqual({ type: 'topics', topics: ['duty'] })
    })

    it('lists the users to assign only to the planners', async () => {
      const asAttendeeCookies = await attendeeCookie()
      const asAttendee = await app.inject({
        method: 'GET',
        url: '/api/general/duty/users',
        cookies: asAttendeeCookies,
      })
      const asAdmin = await app.inject({
        method: 'GET',
        url: '/api/general/duty/users',
        cookies: adminCookie(),
      })

      expect(asAttendee.statusCode).toBe(403)
      expect(asAdmin.statusCode).toBe(200)
      expect(asAdmin.json<DutyUsersPayloadSchema>().users).toContainEqual({
        id: 1,
        displayName: expect.any(String) as string,
      })
    })

    it('dutyNow works without login and has no note', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/general/duty/now',
      })

      expect(response.statusCode).toBe(200)
      expect(Object.keys(response.json())).toEqual([
        'running',
        'next',
        'openTickets',
      ])
    })
  })

  describe('parties', () => {
    it('archive needs the permission (403 for group 2)', async () => {
      const responseCookies = await attendeeCookie()
      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/parties/archive',
        cookies: responseCookies,
        payload: {
          name: 'LanLoft 2027',
          start: '2027-03-12',
          end: '2027-03-14',
          acceptOpenMoney: false,
        },
      })

      expect(response.statusCode).toBe(403)
    })

    it('the open loans need the permission to archive (403 for group 2)', async () => {
      const responseCookies = await attendeeCookie()
      const response = await app.inject({
        method: 'GET',
        url: '/api/admin/parties/open-loans',
        cookies: responseCookies,
      })

      expect(response.statusCode).toBe(403)
    })

    it('serves the recap of the running party without login', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/general/parties/live',
      })

      expect(response.statusCode).toBe(200)
      expect(response.json<PartyRecapLivePayload>().recap).not.toHaveProperty(
        'money',
      )
    })
  })

  describe('live updates', () => {
    // wrapped, so awaiting the connection doesn't wait for the message as well
    const connect = async () => {
      const socket = await app.injectWS('/api/live-updates')
      const nextMessage = new Promise<unknown>((resolve) => {
        socket.once('message', (data) => {
          resolve(JSON.parse((data as Buffer).toString()))
          socket.terminate()
        })
      })
      return { nextMessage }
    }

    it('should tell the clients when a machine reports another game', async () => {
      const { nextMessage } = await connect()

      const response = await app.inject({
        method: 'GET',
        url: '/api/gaming/playing/eti',
        query: {
          macaddr1: `live-updates-${Date.now()}`,
          board_manufacturer: 'test',
          baseboard: 'test',
          system_product_name: 'test',
          bios_release: 'test',
          cpu: 'test',
          windows_edition: 'test',
          player_name: 'Player1',
          current_game: 'cs2',
        },
      })

      expect(response.statusCode).toBe(200)
      expect(await nextMessage).toEqual({ type: 'topics', topics: ['playing'] })
    })

    it('should tell the clients about the topics of a route once it succeeded', async () => {
      const { nextMessage } = await connect()

      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/feedback',
        payload: { feedback: 'More pizza', username: 'Player1' },
      })

      expect(response.statusCode).toBe(200)
      expect(await nextMessage).toEqual({
        type: 'topics',
        topics: ['feedback'],
      })
    })
  })
})

describe('game server polling', () => {
  const mockPoll = () => ({
    handlePolling: vi
      .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
      .mockResolvedValue(undefined),
    startPoll: vi
      .spyOn(GamedigGameServerPoll.prototype, 'startPoll')
      .mockResolvedValue(undefined),
    stopPoll: vi
      .spyOn(GamedigGameServerPoll.prototype, 'stopPoll')
      .mockResolvedValue(undefined),
  })

  it('should poll the game servers right away and regularly once listening', async () => {
    const poll = mockPoll()
    const app = await createServer({ pollGameServers: true })

    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(poll.startPoll).toHaveBeenCalledOnce()
    })
    expect(poll.handlePolling).toHaveBeenCalledOnce()
    expect(poll.stopPoll).not.toHaveBeenCalled()

    await app.close()

    expect(poll.stopPoll).toHaveBeenCalledOnce()
  })

  it('should finish the first poll before closing the database', async () => {
    vi.spyOn(GamedigGameServerPoll.prototype, 'startPoll').mockResolvedValue(
      undefined,
    )
    // the real poll, held while it reads the servers, so the stop has to wait for it
    let finishPoll: (() => void) | undefined
    const findAllWithInfo = vi
      .spyOn(GameServersRepository.prototype, 'findAllWithInfo')
      .mockReturnValue(
        new Promise((resolve) => {
          finishPoll = () => {
            resolve([])
          }
        }),
      )
    const app = await createServer({ pollGameServers: true })
    await app.listen({ port: 0 })
    await vi.waitFor(() => {
      expect(findAllWithInfo).toHaveBeenCalledOnce()
    })

    let isClosed = false
    const closing = app.close().then(() => {
      isClosed = true
    })
    await new Promise((resolve) => {
      setTimeout(resolve, 50)
    })
    expect(isClosed).toBe(false)

    finishPoll?.()
    await closing
    expect(isClosed).toBe(true)
  })

  it('should not poll the game servers unless asked to', async () => {
    const poll = mockPoll()
    const app = await createServer()

    await app.listen({ port: 0 })
    await app.close()

    expect(poll.handlePolling).not.toHaveBeenCalled()
    expect(poll.startPoll).not.toHaveBeenCalled()
  })

  it('should wait for a poll that pollNow started before closing the database, even when it does not poll regularly', async () => {
    let finishPoll: (() => void) | undefined
    const findAllWithInfo = vi
      .spyOn(GameServersRepository.prototype, 'findAllWithInfo')
      .mockReturnValue(
        new Promise((resolve) => {
          finishPoll = () => {
            resolve([])
          }
        }),
      )
    const app = await createServer()
    await app.listen({ port: 0 })
    // the agent token is not set in the test database, so the poll queries the servers itself
    void app.gameServerPoll.pollNow()
    await vi.waitFor(() => {
      expect(findAllWithInfo).toHaveBeenCalledOnce()
    })

    let isClosed = false
    const closing = app.close().then(() => {
      isClosed = true
    })
    await new Promise((resolve) => {
      setTimeout(resolve, 50)
    })
    expect(isClosed).toBe(false)

    finishPoll?.()
    await closing
    expect(isClosed).toBe(true)
  })
})

describe('pruning the audit log', () => {
  const mockPruner = () => ({
    pruneNow: vi
      .spyOn(AuditLogPruner.prototype, 'pruneNow')
      .mockResolvedValue(undefined),
    start: vi
      .spyOn(AuditLogPruner.prototype, 'start')
      .mockReturnValue(undefined),
    stop: vi
      .spyOn(AuditLogPruner.prototype, 'stop')
      .mockResolvedValue(undefined),
  })

  it('prunes the audit log once listening, and not unless asked to', async () => {
    const pruner = mockPruner()
    const idle = await createServer()
    await idle.listen({ port: 0 })
    await idle.close()
    expect(pruner.pruneNow).not.toHaveBeenCalled()
    expect(pruner.start).not.toHaveBeenCalled()

    const app = await createServer({ pruneAuditLog: true })
    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(pruner.start).toHaveBeenCalledOnce()
    })
    expect(pruner.pruneNow).toHaveBeenCalledOnce()
    expect(pruner.stop).not.toHaveBeenCalled()

    await app.close()

    expect(pruner.stop).toHaveBeenCalledOnce()
  })
})

describe('sweeping the unnamed images', () => {
  it('sweeps once listening, and not unless asked to', async () => {
    const sweepNow = vi
      .spyOn(MarkupImageSweeper.prototype, 'sweepNow')
      .mockResolvedValue(undefined)
    const start = vi
      .spyOn(MarkupImageSweeper.prototype, 'start')
      .mockReturnValue(undefined)
    const stop = vi
      .spyOn(MarkupImageSweeper.prototype, 'stop')
      .mockResolvedValue(undefined)
    const idle = await createServer()
    await idle.listen({ port: 0 })
    await idle.close()
    expect(sweepNow).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()

    const app = await createServer({ sweepMarkupImages: true })
    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(start).toHaveBeenCalledOnce()
    })
    expect(sweepNow).toHaveBeenCalledOnce()
    expect(stop).not.toHaveBeenCalled()

    await app.close()

    expect(stop).toHaveBeenCalledOnce()
  })
})

describe('watching the free storage', () => {
  it('checks the storage once listening, and not unless asked to', async () => {
    const checkNow = vi
      .spyOn(StorageWatcher.prototype, 'checkNow')
      .mockResolvedValue(undefined)
    const start = vi
      .spyOn(StorageWatcher.prototype, 'start')
      .mockReturnValue(undefined)
    const stop = vi
      .spyOn(StorageWatcher.prototype, 'stop')
      .mockResolvedValue(undefined)
    const idle = await createServer()
    await idle.listen({ port: 0 })
    await idle.close()
    expect(checkNow).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()

    const app = await createServer({ watchStorage: true })
    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(start).toHaveBeenCalledOnce()
    })
    expect(checkNow).toHaveBeenCalledOnce()
    expect(stop).not.toHaveBeenCalled()

    await app.close()

    expect(stop).toHaveBeenCalledOnce()
  })
})

describe('closing stale game searches', () => {
  const mockCloser = () => ({
    closeNow: vi
      .spyOn(GameSearchCloser.prototype, 'closeNow')
      .mockResolvedValue(undefined),
    start: vi
      .spyOn(GameSearchCloser.prototype, 'start')
      .mockReturnValue(undefined),
    stop: vi
      .spyOn(GameSearchCloser.prototype, 'stop')
      .mockResolvedValue(undefined),
  })

  it('should close the stale searches right away and regularly once listening', async () => {
    const closer = mockCloser()
    const app = await createServer({ closeStaleGameSearches: true })

    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(closer.start).toHaveBeenCalledOnce()
    })
    expect(closer.closeNow).toHaveBeenCalledOnce()
    expect(closer.stop).not.toHaveBeenCalled()

    await app.close()

    expect(closer.stop).toHaveBeenCalledOnce()
  })

  it('should tell the clients when it closed searches', async () => {
    vi.spyOn(GameSearchRepository.prototype, 'closeStale').mockResolvedValue([
      { id: 1, game: 'Quake', userIds: [] },
    ])
    const app = await createServer({ closeStaleGameSearches: true })
    try {
      // connected before the close on listening, whose message arrives about a second later
      const socket = await app.injectWS('/api/live-updates')
      const nextMessage = new Promise<unknown>((resolve) => {
        socket.once('message', (data) => {
          resolve(JSON.parse((data as Buffer).toString()))
          socket.terminate()
        })
      })

      await app.listen({ port: 0 })

      expect(await nextMessage).toEqual({
        type: 'topics',
        topics: ['gameSearch'],
      })
    } finally {
      await app.close()
    }
  })

  it('should tell the members of each closed search about it', async () => {
    vi.spyOn(GameSearchRepository.prototype, 'closeStale').mockResolvedValue([
      { id: 1, game: 'Quake', userIds: [3, 4] },
      { id: 2, game: 'Doom', userIds: [5] },
    ])
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)
    const app = await createServer({ closeStaleGameSearches: true })
    try {
      await app.listen({ port: 0 })

      await vi.waitFor(() => {
        expect(notifyMock).toHaveBeenCalledTimes(2)
      })
      expect(notifyMock).toHaveBeenNthCalledWith(
        1,
        [3, 4],
        NotificationKey.GAME_SEARCH_CLOSED,
        { game: 'Quake' },
      )
      expect(notifyMock).toHaveBeenNthCalledWith(
        2,
        [5],
        NotificationKey.GAME_SEARCH_CLOSED,
        { game: 'Doom' },
      )
    } finally {
      await app.close()
    }
  })

  it('should finish a running close before closing the database', async () => {
    let finishClose: ((closed: []) => void) | undefined
    const closeStale = vi
      .spyOn(GameSearchRepository.prototype, 'closeStale')
      .mockReturnValue(
        new Promise<[]>((resolve) => {
          finishClose = resolve
        }),
      )
    const app = await createServer({ closeStaleGameSearches: true })
    await app.listen({ port: 0 })
    await vi.waitFor(() => {
      expect(closeStale).toHaveBeenCalledOnce()
    })

    let isClosed = false
    const closing = app.close().then(() => {
      isClosed = true
    })
    await new Promise((resolve) => {
      setTimeout(resolve, 50)
    })
    expect(isClosed).toBe(false)

    finishClose?.([])
    await closing
    expect(isClosed).toBe(true)
  })

  it('should not close the stale searches unless asked to', async () => {
    const closer = mockCloser()
    const app = await createServer()

    await app.listen({ port: 0 })
    await app.close()

    expect(closer.closeNow).not.toHaveBeenCalled()
    expect(closer.start).not.toHaveBeenCalled()
  })
})

describe('reopening the shop', () => {
  it('should start the reopener once listening and stop it on close', async () => {
    const start = vi
      .spyOn(ShopReopener.prototype, 'start')
      .mockResolvedValue(undefined)
    const stop = vi
      .spyOn(ShopReopener.prototype, 'stop')
      .mockResolvedValue(undefined)
    const app = await createServer({ reopenShop: true })

    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(start).toHaveBeenCalledOnce()
    })
    expect(stop).not.toHaveBeenCalled()

    await app.close()

    expect(stop).toHaveBeenCalledOnce()
  })

  it('should not start the reopener by default', async () => {
    const start = vi
      .spyOn(ShopReopener.prototype, 'start')
      .mockResolvedValue(undefined)
    const app = await createServer()

    await app.listen({ port: 0 })
    await app.close()

    expect(start).not.toHaveBeenCalled()
  })
})

describe('reminding about timetable entries', () => {
  const mockReminder = () => ({
    runNow: vi
      .spyOn(TimetableReminder.prototype, 'runNow')
      .mockResolvedValue(undefined),
    start: vi
      .spyOn(TimetableReminder.prototype, 'start')
      .mockReturnValue(undefined),
    stop: vi
      .spyOn(TimetableReminder.prototype, 'stop')
      .mockResolvedValue(undefined),
  })

  it('should remind right away and regularly once listening', async () => {
    const reminder = mockReminder()
    const app = await createServer({ remindTimetable: true })

    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(reminder.start).toHaveBeenCalledOnce()
    })
    expect(reminder.runNow).toHaveBeenCalledOnce()
    expect(reminder.stop).not.toHaveBeenCalled()

    await app.close()

    expect(reminder.stop).toHaveBeenCalledOnce()
  })

  it('should notify the users of a due entry once listening', async () => {
    vi.spyOn(
      TimetableRemindersRepository.prototype,
      'findDue',
    ).mockResolvedValue([
      {
        timetableId: 1,
        title: 'Opening',
        start: new Date(Date.now() + 5 * 60_000),
        userIds: [3, 4],
      },
    ])
    const markSent = vi
      .spyOn(TimetableRemindersRepository.prototype, 'markSent')
      .mockResolvedValue()
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)
    const app = await createServer({ remindTimetable: true })
    try {
      await app.listen({ port: 0 })

      await vi.waitFor(() => {
        expect(markSent).toHaveBeenCalledOnce()
      })
      expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
        [3, 4],
        NotificationKey.TIMETABLE_REMINDER,
        { title: 'Opening', time: expect.any(String) as string },
      )
    } finally {
      await app.close()
    }
  })

  it('should finish a running poll before closing the database', async () => {
    let finishPoll: ((due: []) => void) | undefined
    const findDue = vi
      .spyOn(TimetableRemindersRepository.prototype, 'findDue')
      .mockReturnValue(
        new Promise<[]>((resolve) => {
          finishPoll = resolve
        }),
      )
    const app = await createServer({ remindTimetable: true })
    await app.listen({ port: 0 })
    await vi.waitFor(() => {
      expect(findDue).toHaveBeenCalledOnce()
    })

    let isClosed = false
    const closing = app.close().then(() => {
      isClosed = true
    })
    await new Promise((resolve) => {
      setTimeout(resolve, 50)
    })
    expect(isClosed).toBe(false)

    finishPoll?.([])
    await closing
    expect(isClosed).toBe(true)
  })

  it('should not remind unless asked to', async () => {
    const reminder = mockReminder()
    const findDue = vi.spyOn(TimetableRemindersRepository.prototype, 'findDue')
    const app = await createServer()

    await app.listen({ port: 0 })
    await app.close()

    expect(reminder.runNow).not.toHaveBeenCalled()
    expect(reminder.start).not.toHaveBeenCalled()
    expect(findDue).not.toHaveBeenCalled()
  })
})

describe('reminding about help requests', () => {
  const mockReminder = () => ({
    start: vi
      .spyOn(HelpDeskReminder.prototype, 'start')
      .mockReturnValue(undefined),
    stop: vi
      .spyOn(HelpDeskReminder.prototype, 'stop')
      .mockResolvedValue(undefined),
  })

  it('should start once listening and stop on close', async () => {
    const reminder = mockReminder()
    const app = await createServer({ remindHelpDesk: true })

    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(reminder.start).toHaveBeenCalledOnce()
    })
    expect(reminder.stop).not.toHaveBeenCalled()

    await app.close()

    expect(reminder.stop).toHaveBeenCalledOnce()
  })

  it('should not remind unless asked to', async () => {
    const reminder = mockReminder()
    const app = await createServer()

    await app.listen({ port: 0 })
    await app.close()

    expect(reminder.start).not.toHaveBeenCalled()
  })
})

describe('reminding about duty shifts', () => {
  const mockReminder = () => ({
    start: vi
      .spyOn(DutyShiftReminder.prototype, 'start')
      .mockReturnValue(undefined),
    stop: vi
      .spyOn(DutyShiftReminder.prototype, 'stop')
      .mockResolvedValue(undefined),
  })

  it('should start once listening and stop on close', async () => {
    const reminder = mockReminder()
    const app = await createServer({ remindDuty: true })

    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(reminder.start).toHaveBeenCalledOnce()
    })
    expect(reminder.stop).not.toHaveBeenCalled()

    await app.close()

    expect(reminder.stop).toHaveBeenCalledOnce()
  })

  it('should not remind unless asked to', async () => {
    const reminder = mockReminder()
    const app = await createServer()

    await app.listen({ port: 0 })
    await app.close()

    expect(reminder.start).not.toHaveBeenCalled()
  })
})

describe('sending scheduled announcements', () => {
  const mockScheduler = () => ({
    runNow: vi
      .spyOn(AnnouncementScheduler.prototype, 'runNow')
      .mockResolvedValue(undefined),
    start: vi
      .spyOn(AnnouncementScheduler.prototype, 'start')
      .mockReturnValue(undefined),
    stop: vi
      .spyOn(AnnouncementScheduler.prototype, 'stop')
      .mockResolvedValue(undefined),
  })

  it('should send right away and regularly once listening, and stop on close', async () => {
    const scheduler = mockScheduler()
    const app = await createServer({ sendScheduledAnnouncements: true })

    await app.listen({ port: 0 })

    await vi.waitFor(() => {
      expect(scheduler.start).toHaveBeenCalledOnce()
    })
    expect(scheduler.runNow).toHaveBeenCalledOnce()
    expect(scheduler.stop).not.toHaveBeenCalled()

    await app.close()

    expect(scheduler.stop).toHaveBeenCalledOnce()
  })

  it('should send a due announcement to everyone once listening', async () => {
    vi.spyOn(
      ScheduledAnnouncementsRepository.prototype,
      'findDue',
    ).mockResolvedValue([
      {
        id: 4,
        message: 'Doors close',
        takeoverSeconds: 90,
        targets: [],
        createdBy: 8,
        // due just now, so well inside the grace for a late entry
        sendAt: new Date(),
      },
    ])
    const announce = vi
      .spyOn(Notifier.prototype, 'announceWithId')
      .mockResolvedValue({ outcome: 'sent', id: 1 })
    const app = await createServer({ sendScheduledAnnouncements: true })
    try {
      await app.listen({ port: 0 })

      await vi.waitFor(() => {
        expect(announce).toHaveBeenCalledOnce()
      })
      expect(announce).toHaveBeenCalledWith(
        'Doors close',
        null,
        {
          id: 4,
          message: 'Doors close',
          targets: [],
          takeoverSeconds: 90,
          dueBy: expect.any(Date) as Date,
        },
        90,
      )
    } finally {
      await app.close()
    }
  })

  it('should not send unless asked to', async () => {
    const scheduler = mockScheduler()
    const app = await createServer()

    await app.listen({ port: 0 })
    await app.close()

    expect(scheduler.runNow).not.toHaveBeenCalled()
    expect(scheduler.start).not.toHaveBeenCalled()
  })
})
