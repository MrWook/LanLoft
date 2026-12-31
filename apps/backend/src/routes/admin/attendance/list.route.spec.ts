import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import listAttendanceRoute from './list.route'

const user = (
  id: number,
  paidAt: Date | null,
  checkedInAt: Date | null,
  status = UserStatus.ACTIVE,
) => ({
  id,
  username: `user${id}`,
  password: 'hash',
  status,
  isSuper: false,
  mustChangePassword: false,
  passwordChangedAt: null,
  isSimulated: false,
  quietHoursMode: QuietHoursMode.DEFAULT,
  quietHoursStart: null,
  quietHoursEnd: null,
  doNotDisturbUntil: null,
  nickname: null,
  clanTag: null,
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
  paidAt,
  checkedInAt,
  permissionGroupId: 2,
})

describe('GET /admin/attendance', () => {
  it('should need a permission', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(listAttendanceRoute, { prefix: '/attendance' })

    // Fastify adds a HEAD route to every GET route.
    expect(routes.filter(({ method }) => method === 'GET')).toEqual([
      {
        method: 'GET',
        config: { name: 'attendanceList', isPermissionNeeded: true },
      },
    ])
  })

  it('should list the active users without their secrets and count them, and the sign-ups apart', async () => {
    const paid = new Date('2026-11-21T10:00:00.000Z')
    const findMock = vi
      .spyOn(UsersRepository.prototype, 'findByStatus')
      .mockImplementation(async (status) =>
        status === UserStatus.ACTIVE
          ? [user(1, paid, paid), user(2, paid, null), user(3, null, null)]
          : [{ ...user(4, null, null, status), nickname: 'Newbie' }],
      )

    const app = await setupFastify()
    app.register(listAttendanceRoute, { prefix: '/attendance' })
    const response = await app.inject({ method: 'GET', url: '/attendance' })

    expect(response.statusCode).toBe(200)
    expect(findMock.mock.calls).toEqual([
      [UserStatus.ACTIVE],
      [UserStatus.REGISTERED],
    ])
    expect(response.json()).toEqual({
      users: [
        {
          id: 1,
          username: 'user1',
          nickname: null,
          status: 'active',
          paidAt: paid.toISOString(),
          checkedInAt: paid.toISOString(),
        },
        {
          id: 2,
          username: 'user2',
          nickname: null,
          status: 'active',
          paidAt: paid.toISOString(),
          checkedInAt: null,
        },
        {
          id: 3,
          username: 'user3',
          nickname: null,
          status: 'active',
          paidAt: null,
          checkedInAt: null,
        },
      ],
      pending: [{ id: 4, username: 'user4', nickname: 'Newbie' }],
      counts: { active: 3, paid: 2, checkedIn: 1 },
    })
  })
})
