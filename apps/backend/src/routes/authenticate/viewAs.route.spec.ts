import { describe, expect, it, vi } from 'vitest'
import { QuietHoursMode } from '@repo/shared/src/api/notificationAreas'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import PermissionGroupsRepository from '../../db/repository/PermissionGroups'
import UsersRepository from '../../db/repository/Users'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import registerJwt from '../../../tests/setup/registerJwt'
import { readAudit } from '../../services/auditLog/auditContext'
import LiveUpdatesService from '../../services/LiveUpdates'
import viewAsRoute from './viewAs.route'
import viewAsEndRoute from './viewAsEnd.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

type Audit = ReturnType<typeof readAudit>

// Stands in for the authentication hook, which sets request.user
const setupApp = async (audits: Audit[] = []) => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  app.decorate('liveUpdates', new LiveUpdatesService())
  await registerJwt(app)
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 5,
      username: 'admin1',
      permissionGroupId: 1,
      isSuper: false,
      exp: new Date(),
    }
  })
  app.addHook('onResponse', async (request) => {
    audits.push(readAudit(request))
  })
  app.register(viewAsRoute)
  app.register(viewAsEndRoute)
  await app.ready()
  return app
}

const storedUser = () => ({
  id: 5,
  username: 'admin1',
  password: 'hash',
  status: UserStatus.ACTIVE,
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
  paidAt: null,
  checkedInAt: null,
  permissionGroupId: 1,
})

const mockGroup = (name: string | null) =>
  vi
    .spyOn(PermissionGroupsRepository.prototype, 'findById')
    .mockResolvedValue(name === null ? null : { id: 7, name })

describe('PUT /view-as', () => {
  it('starts a view, sets the claim and closes the sockets of the user', async () => {
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    mockGroup('crew')
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/view-as',
      payload: { permissionGroupId: 7 },
    })

    expect(response.statusCode).toBe(200)
    expect(closeUser).toHaveBeenCalledExactlyOnceWith(5)
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    expect(
      app.jwt.decode<Record<string, unknown>>(cookie?.value ?? ''),
    ).toMatchObject({
      userId: 5,
      permissionGroupId: 1,
      viewAsGroupId: 7,
    })
  })

  it('refuses the admin group with 400', async () => {
    mockGroup('admin')
    const findUser = vi.spyOn(UsersRepository.prototype, 'findById')
    const closeUser = vi.spyOn(LiveUpdatesService.prototype, 'closeUser')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/view-as',
      payload: { permissionGroupId: 1 },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('viewAsGroupInvalid')
    expect(findUser).not.toHaveBeenCalled()
    expect(closeUser).not.toHaveBeenCalled()
  })

  it('answers 404 for a group that does not exist', async () => {
    mockGroup(null)
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/view-as',
      payload: { permissionGroupId: 99 },
    })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupNotFound')
  })

  it('audits the start and the end', async () => {
    mockGroup('crew')
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const audits: Audit[] = []
    const app = await setupApp(audits)

    await app.inject({
      method: 'PUT',
      url: '/view-as',
      payload: { permissionGroupId: 7 },
    })
    await app.inject({ method: 'DELETE', url: '/view-as' })

    expect(audits[0]).toMatchObject({
      isForced: true,
      targetId: 7,
      viewAsGroupId: 7,
      change: { action: 'viewAsStart', groupName: 'crew' },
    })
    expect(audits[1]).toMatchObject({
      isForced: true,
      change: { action: 'viewAsEnd' },
    })
  })
})

describe('DELETE /view-as', () => {
  it('ends the view and closes the sockets of the user', async () => {
    const closeUser = vi
      .spyOn(LiveUpdatesService.prototype, 'closeUser')
      .mockReturnValue(undefined)
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser(),
    )
    const app = await setupApp()

    const response = await app.inject({ method: 'DELETE', url: '/view-as' })

    expect(response.statusCode).toBe(200)
    const cookie = response.cookies.find(
      (entry) => entry.name === 'authorization',
    )
    const claims = app.jwt.decode<Record<string, unknown>>(cookie?.value ?? '')
    expect(claims).toMatchObject({ userId: 5 })
    expect(claims).not.toHaveProperty('viewAsGroupId')
    expect(closeUser).toHaveBeenCalledExactlyOnceWith(5)
  })
})
