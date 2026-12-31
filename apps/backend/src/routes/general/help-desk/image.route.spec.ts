import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pluginStatic from '@fastify/static'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import PermissionsRepository from '../../../db/repository/Permissions'
import UsersRepository from '../../../db/repository/Users'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import createFilePlugin from '../../../fastify/plugins/createFile'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import imageRoute from './image.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const STORED = '/.private/help-desk/3f0c.png'

describe('GET /general/help-desk/:id/image', () => {
  let uploadPath: string

  beforeEach(() => {
    uploadPath = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    vi.spyOn(HelpDeskTicketsRepository.prototype, 'findById').mockResolvedValue(
      {
        id: 9,
        userId: 5,
        claimedName: null,
        category: HelpDeskCategory.NETWORK,
        text: 'help',
        seatLabel: null,
        createdAt: new Date(),
        queuedAt: new Date(),
        reminderStage: 0,
        claimedByUserId: null,
        claimedAt: null,
        closedAt: null,
        answer: null,
        imageFileId: 31,
      },
    )
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'findImagePath',
    ).mockResolvedValue(STORED)
    vi.spyOn(PermissionsRepository.prototype, 'findRoutePermission')
  })

  afterEach(() => {
    fs.rmSync(uploadPath, { recursive: true, force: true })
  })

  const setupApp = async () => {
    const app = await setupFastify()
    app.decorate('config', createTestConfig({ uploadPath }))
    await registerJwt(app)
    await app.register(createFilePlugin)
    // wired like src/fastify/plugins/index.ts
    await app.register(pluginStatic, {
      root: uploadPath,
      prefix: '/public/',
      dotfiles: 'ignore',
    })
    app.register(imageRoute, { prefix: '/help-desk' })
    fs.writeFileSync(path.join(uploadPath, STORED), 'png-bytes')
    return app
  }

  // a session of the given user, as the login would issue it
  const asUser = async (
    app: Awaited<ReturnType<typeof setupApp>>,
    userId: number,
    isSuper = false,
    mustChangePassword = false,
  ) => {
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      status: UserStatus.ACTIVE,
      username: `user${userId.toString()}`,
      permissionGroupId: 2,
      isSuper,
      mustChangePassword,
      passwordChangedAt: null,
    })
    await app.ready()
    return {
      authorization: app.jwt.sign(
        {
          userId,
          username: `user${userId.toString()}`,
          permissionGroupId: 2,
          isSuper,
          passwordChangedAt: null,
          sessionEpoch: null,
        },
        { expiresIn: '1h' },
      ),
    }
  }

  const get = async (
    userId: number | null,
    isSuper = false,
    mustChangePassword = false,
  ) => {
    const app = await setupApp()
    const cookies = await (userId === null
      ? {}
      : asUser(app, userId, isSuper, mustChangePassword))
    return await app.inject({
      method: 'GET',
      url: '/help-desk/9/image',
      cookies,
    })
  }

  it('is reachable without a permission, the handler checks the viewer', async () => {
    const app = await setupFastify()
    const configs: unknown[] = []
    app.addHook('onRoute', ({ config }) => {
      configs.push(config)
    })
    await app.register(imageRoute, { prefix: '/help-desk' })

    // fastify adds a HEAD route for a GET, which carries the same config
    expect(configs.length).toBeGreaterThan(0)
    for (const config of configs) {
      expect(config).toEqual({
        name: 'helpDeskImage',
        isPermissionNeeded: false,
      })
    }
  })

  it('serves the picture to the asker', async () => {
    const response = await get(5)

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('png-bytes')
    expect(response.headers['content-type']).toBe('image/png')
  })

  it('serves it to a helpDeskClaim holder', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 1,
      permissionGroupId: 2,
      routeName: 'helpDeskClaim',
    })

    const response = await get(8)

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('png-bytes')
  })

  it('answers 404 to another attendee', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)

    const response = await get(8)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
  })

  it('answers 404 for a ticket without a picture', async () => {
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'findImagePath',
    ).mockResolvedValue(null)

    const response = await get(5)

    expect(response.statusCode).toBe(404)
  })

  it('answers 401 without a session', async () => {
    const response = await get(null)

    expect(response.statusCode).toBe(401)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.authenticationNeeded,
    )
  })

  it('answers 401 to a handler who must change the password', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 1,
      permissionGroupId: 2,
      routeName: 'helpDeskClaim',
    })

    const response = await get(8, false, true)

    expect(response.statusCode).toBe(401)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.authenticationNeeded,
    )
  })

  // a forgotten password's reset sets the flag on the asker, whose own ticket must stay held back as well
  it('answers 401 to the asker who must change the password', async () => {
    const response = await get(5, false, true)

    expect(response.statusCode).toBe(401)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.authenticationNeeded,
    )
  })

  it('sets Cache-Control private', async () => {
    const response = await get(5)

    expect(response.headers['cache-control']).toBe('private, no-cache')
  })

  it('is not reachable under /public', async () => {
    const app = await setupApp()

    for (const url of [
      `/public${STORED}`,
      '/public/.private/help-desk/3f0c.png',
      '/public/private/help-desk/3f0c.png',
    ]) {
      const response = await app.inject({ method: 'GET', url })
      expect(response.statusCode).toBe(404)
    }
  })
})
