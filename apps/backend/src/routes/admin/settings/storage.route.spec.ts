import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ADMIN_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import { predefinedGrants } from '../../../db/seeds/predefinedPermissionGroups'
import {
  NOTIFICATION_AREA_PERMISSIONS,
  NotificationArea,
} from '@repo/shared/src/api/notificationAreas'
import storageRoute from './storage.route'

describe('GET /admin/settings/storage', () => {
  let uploadPath: string
  const execute = vi.fn()

  beforeEach(() => {
    uploadPath = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-storage-'))
    execute.mockReset()
    execute.mockResolvedValue([[{ name: 'users', size: '2048' }], []])
  })

  afterEach(() => {
    vi.useRealTimers()
    fs.rmSync(uploadPath, { recursive: true, force: true })
  })

  const setupApp = async (
    onRequest?: (name: string, group: string) => boolean,
    group = ADMIN_PERMISSION_GROUP_NAME,
  ) => {
    const app = await setupFastify({ db: { execute } as never })
    app.decorate('config', createTestConfig({ uploadPath }))
    if (onRequest) {
      // Stands in for the authentication hook, which checks the route's name against the group's permissions
      app.addHook('onRequest', async (request, reply) => {
        const { name } = request.routeOptions.config
        if (!onRequest(name, group)) {
          return reply.code(403).send({ error: 'accessDenied' })
        }
      })
    }
    app.register(storageRoute)
    return app
  }

  const holds = (name: string, group: string) =>
    predefinedGrants().some(
      (grant) => grant.groupName === group && grant.routeName === name,
    )

  it('should return the usage to an admin', async () => {
    const app = await setupApp(holds)

    const response = await app.inject({ method: 'GET', url: '/storage' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      uploads: { total: 0, largest: [] },
      database: { total: 2048, largestTables: [{ name: 'users', size: 2048 }] },
      backupNeeds: 2048,
    })
    expect(
      response.json<{ disk: { total: number } }>().disk.total,
    ).toBeGreaterThan(0)
  })

  it('should be the permission the storage notification area waits for', async () => {
    const names: string[] = []
    const app = await setupApp((name) => {
      names.push(name)
      return true
    })

    await app.inject({ method: 'GET', url: '/storage' })

    expect(names).toEqual([
      NOTIFICATION_AREA_PERMISSIONS[NotificationArea.STORAGE],
    ])
  })

  it('should refuse orga with 403', async () => {
    const app = await setupApp(holds, 'orga')

    const response = await app.inject({ method: 'GET', url: '/storage' })

    expect(response.statusCode).toBe(403)
    expect(execute).not.toHaveBeenCalled()
  })

  it('should answer from the cache within a minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const app = await setupApp()

    await app.inject({ method: 'GET', url: '/storage' })
    vi.advanceTimersByTime(30_000)
    await app.inject({ method: 'GET', url: '/storage' })
    expect(execute).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(31_000)
    await app.inject({ method: 'GET', url: '/storage' })
    expect(execute).toHaveBeenCalledTimes(2)
  })
})
