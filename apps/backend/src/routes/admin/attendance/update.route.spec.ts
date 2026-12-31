import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import updateAttendanceRoute from './update.route'

const checkedInAt = new Date('2026-11-21T10:00:00.000Z')

const updatedUser = {
  id: 5,
  username: 'user5',
  password: 'hash',
  status: UserStatus.ACTIVE,
  isSuper: false,
  mustChangePassword: false,
  passwordChangedAt: null,
  nickname: null,
  clanTag: null,
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
  paidAt: null,
  checkedInAt,
  permissionGroupId: 2,
}

describe('PUT /admin/attendance/:id', () => {
  it('should need a permission and publish users', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(updateAttendanceRoute)

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'attendanceUpdate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.USERS],
        },
      },
    ])
  })

  it('should answer the updated entry', async () => {
    const setMock = vi
      .spyOn(UsersRepository.prototype, 'setAttendance')
      .mockResolvedValue(updatedUser)

    const app = await setupFastify()
    app.register(updateAttendanceRoute, { prefix: '/attendance' })
    const response = await app.inject({
      method: 'PUT',
      url: '/attendance/5',
      payload: { checkedIn: true },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      id: 5,
      username: 'user5',
      status: 'active',
      paidAt: null,
      checkedInAt: checkedInAt.toISOString(),
    })
    expect(setMock).toHaveBeenCalledWith(
      5,
      { checkedIn: true },
      expect.any(Date),
    )
  })

  it('should answer userNotFound for an unknown id', async () => {
    vi.spyOn(UsersRepository.prototype, 'setAttendance').mockResolvedValue(null)

    const app = await setupFastify()
    app.register(updateAttendanceRoute, { prefix: '/attendance' })
    const response = await app.inject({
      method: 'PUT',
      url: '/attendance/99',
      payload: { paid: true },
    })

    // the code answers 400 wherever the codebase throws it
    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('userNotFound')
  })
})
