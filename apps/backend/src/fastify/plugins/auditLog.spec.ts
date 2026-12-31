import { afterEach, describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import registerMultipart from '../../../tests/setup/registerMultipart'
import AuditLogRepository from '../../db/repository/AuditLog'
import { auditRequest } from '../../services/auditLog/auditContext'
import pluginAuditLog from './auditLog'

const setupApp = async (viewAsGroupId?: number) => {
  const app = await setupFastify()
  // stands in for the authentication hook
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 7,
      username: 'alice',
      exp: new Date(),
      permissionGroupId: 1,
      isSuper: false,
      ...(viewAsGroupId !== undefined && {
        viewAs: {
          permissionGroupId: viewAsGroupId,
          name: 'crew',
          isViewerSuper: false,
        },
      }),
    }
  })
  await registerMultipart(app)
  await app.register(pluginAuditLog)
  const createMock = vi
    .spyOn(AuditLogRepository.prototype, 'create')
    .mockResolvedValue(undefined)
  vi.spyOn(AuditLogRepository.prototype, 'findScope').mockResolvedValue('staff')
  return { app, createMock }
}

const permission = (name: string) => ({
  config: { name, isPermissionNeeded: true },
})

// A request is answered before its insert starts, so a test that expects no row first waits for a row it does expect.
const foreignKeyError = () =>
  Object.assign(
    new Error(
      'Cannot add or update a child row: CONSTRAINT `auditLog_userId_users_id_fkey` FOREIGN KEY (`userId`)',
    ),
    { code: 'ER_NO_REFERENCED_ROW_2' },
  )

describe('auditLog plugin', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("logs a permission route's write with user, route pattern, target and change", async () => {
    const { app, createMock } = await setupApp()
    app.put('/items/:id', permission('itemsEdit'), async () => ({ ok: true }))

    const response = await app.inject({
      method: 'PUT',
      url: '/items/5?x=1',
      payload: { title: 'a' },
    })

    expect(response.statusCode).toBe(200)
    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    const entry = createMock.mock.calls[0][0]
    expect(entry).toMatchObject({
      userId: 7,
      username: 'alice',
      method: 'PUT',
      routeName: 'itemsEdit',
      url: '/items/:id',
      targetId: 5,
      change: '{"title":"a"}',
    })
    expect(entry.createdAt).toBeInstanceOf(Date)
    expect(entry).not.toHaveProperty('scope')
  })

  it('marks an entry written in the view', async () => {
    const { app, createMock } = await setupApp(7)
    app.put('/items/:id', permission('itemsEdit'), async () => ({ ok: true }))
    app.get('/plain', permission('itemsList'), async () => ({ ok: true }))

    await app.inject({ method: 'PUT', url: '/items/5', payload: { a: 1 } })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0]).toMatchObject({
      username: 'alice',
      viewAsGroupId: 7,
    })
  })

  it('names the view the route sets, not the one the request ran in', async () => {
    const { app, createMock } = await setupApp(7)
    app.put('/switch', permission('viewAsGroup'), async (request) => {
      auditRequest(request, { viewAsGroupId: 9 })
      return { ok: true }
    })

    await app.inject({ method: 'PUT', url: '/switch' })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0]).toMatchObject({ viewAsGroupId: 9 })
  })

  it('leaves the view empty for an entry written without one', async () => {
    const { app, createMock } = await setupApp()
    app.put('/items/:id', permission('itemsEdit'), async () => ({ ok: true }))

    await app.inject({ method: 'PUT', url: '/items/5', payload: { a: 1 } })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0]).toMatchObject({ viewAsGroupId: null })
  })

  it("takes the target of a create from the answer's id", async () => {
    const { app, createMock } = await setupApp()
    app.post('/items', permission('itemsCreate'), async () => ({ id: 42 }))

    await app.inject({ method: 'POST', url: '/items', payload: { a: 1 } })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0].targetId).toBe(42)
  })

  it("passes the detail's scope, and none without one", async () => {
    const { app, createMock } = await setupApp()
    app.post('/with', permission('withScope'), async (request) => {
      auditRequest(request, { scope: 'staff' })
      return {}
    })
    app.post('/without', permission('withoutScope'), async () => ({}))

    await app.inject({ method: 'POST', url: '/with' })
    await app.inject({ method: 'POST', url: '/without' })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(2)
    })
    const byName = Object.fromEntries(
      createMock.mock.calls.map(([entry]) => [entry.routeName, entry]),
    )
    expect(byName.withScope.scope).toBe('staff')
    expect(byName.withoutScope).not.toHaveProperty('scope')
  })

  it('logs nothing for a GET, a route without permission or `audit: false`', async () => {
    const { app, createMock } = await setupApp()
    app.get('/read', permission('read'), async () => ({}))
    app.post('/open', { config: { name: 'open' } }, async () => ({}))
    app.post(
      '/optout',
      { config: { name: 'optout', isPermissionNeeded: true, audit: false } },
      async () => ({}),
    )

    app.post('/sentinel', permission('sentinel'), async () => ({}))

    await app.inject({ method: 'GET', url: '/read' })
    await app.inject({ method: 'POST', url: '/open' })
    await app.inject({ method: 'POST', url: '/optout' })
    await app.inject({ method: 'POST', url: '/sentinel' })

    // the sentinel's row is written last, so nothing of the others is on its way anymore
    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0].routeName).toBe('sentinel')
  })

  it('logs a GET with `audit: true`', async () => {
    const { app, createMock } = await setupApp()
    app.get(
      '/export',
      { config: { name: 'export', isPermissionNeeded: true, audit: true } },
      async () => ({}),
    )

    await app.inject({ method: 'GET', url: '/export' })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0].routeName).toBe('export')
  })

  it('logs an `audit: false` route that called auditRequest', async () => {
    const { app, createMock } = await setupApp()
    app.post(
      '/forced',
      { config: { name: 'forced', isPermissionNeeded: true, audit: false } },
      async (request) => {
        auditRequest(request, { change: { note: 'x' } })
        return {}
      },
    )

    await app.inject({ method: 'POST', url: '/forced' })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0].change).toBe('{"note":"x"}')
  })

  it('writes the row without the user id when the route asks for it', async () => {
    const { app, createMock } = await setupApp()
    app.post('/restore', permission('restore'), async (request) => {
      auditRequest(request, {
        isWithoutUserId: true,
        change: { requestedBy: 'alice' },
      })
      return {}
    })

    await app.inject({ method: 'POST', url: '/restore' })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0]).toMatchObject({
      userId: null,
      username: 'alice',
      change: '{"requestedBy":"alice"}',
    })
  })

  it('logs nothing for a status of 400 or more', async () => {
    const { app, createMock } = await setupApp()
    app.post('/denied', permission('denied'), async () => {
      throw app.customErrors.accessDenied()
    })
    app.post('/broken', permission('broken'), async () => {
      throw new Error('boom')
    })

    app.post('/sentinel', permission('sentinel'), async () => ({}))

    const denied = await app.inject({ method: 'POST', url: '/denied' })
    const broken = await app.inject({ method: 'POST', url: '/broken' })
    await app.inject({ method: 'POST', url: '/sentinel' })

    expect(denied.statusCode).toBeGreaterThanOrEqual(400)
    expect(broken.statusCode).toBe(500)
    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0].routeName).toBe('sentinel')
  })

  it('answers unchanged when the write fails', async () => {
    const { app, createMock } = await setupApp()
    createMock.mockRejectedValue(new Error('gone away'))
    const errorSpy = vi.spyOn(app.log, 'error').mockReturnValue(undefined)
    app.post('/items', permission('itemsCreate'), async () => ({ id: 1 }))

    const response = await app.inject({ method: 'POST', url: '/items' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 1 })
    await vi.waitFor(() => {
      expect(errorSpy).toHaveBeenCalledTimes(1)
    })
  })

  it('logs an upload without touching the stream', async () => {
    const { app, createMock } = await setupApp()
    let read = 0
    app.post('/upload', permission('upload'), async (request) => {
      const body = request.body as {
        file: { filename: string; toBuffer: () => Promise<Buffer> }
      }
      read = (await body.file.toBuffer()).length
      return {}
    })
    const form = new FormData()
    form.append('file', new Blob(['hello world']), 'a.png')

    const response = await app.inject({
      method: 'POST',
      url: '/upload',
      payload: form,
    })

    expect(response.statusCode).toBe(200)
    expect(read).toBe(11)
    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0].change).toBe('{"file":"a.png"}')
  })

  it('answers while the write never finishes', async () => {
    const { app, createMock } = await setupApp()
    createMock.mockReturnValue(new Promise<void>(() => undefined))
    app.post('/items', permission('itemsCreate'), async () => ({ ok: true }))

    // an insert awaited before the answer would leave this call pending, so the race fails it
    const response = await Promise.race([
      app.inject({ method: 'POST', url: '/items' }),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => {
          reject(new Error('the answer waited for the insert'))
        }, 1000),
      ),
    ])

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ ok: true })
    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
  })

  it('waits for a pending write when the server closes', async () => {
    const { app, createMock } = await setupApp()
    let finish: () => void = () => undefined
    createMock.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve
      }),
    )
    app.post('/items', permission('itemsCreate'), async () => ({}))
    await app.inject({ method: 'POST', url: '/items' })
    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })

    let isClosed = false
    const closing = app.close().then(() => {
      isClosed = true
    })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(isClosed).toBe(false)

    finish()
    await closing
    expect(isClosed).toBe(true)
  })

  it('writes the row of a user who deleted themselves without the user and with the name', async () => {
    const { app, createMock } = await setupApp()
    createMock
      .mockRejectedValueOnce(foreignKeyError())
      .mockResolvedValueOnce(undefined)
    const errorSpy = vi.spyOn(app.log, 'error').mockReturnValue(undefined)
    app.delete('/users/:id', permission('usersDelete'), async () => ({}))

    const response = await app.inject({ method: 'DELETE', url: '/users/7' })

    expect(response.statusCode).toBe(200)
    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(2)
    })
    expect(createMock.mock.calls[0][0].userId).toBe(7)
    expect(createMock.mock.calls[1][0]).toMatchObject({
      userId: null,
      username: 'alice',
      routeName: 'usersDelete',
      targetId: 7,
      change: '{"deletedUser":"alice"}',
    })
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('anonymises the row of an attendee route once the user is gone', async () => {
    const { app, createMock } = await setupApp()
    vi.spyOn(AuditLogRepository.prototype, 'findScope').mockResolvedValue(
      'attendee',
    )
    createMock
      .mockRejectedValueOnce(foreignKeyError())
      .mockResolvedValueOnce(undefined)
    app.put('/profile', permission('profileEdit'), async () => ({}))

    await app.inject({
      method: 'PUT',
      url: '/profile',
      payload: { nickname: 'alice' },
    })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(2)
    })
    expect(createMock.mock.calls[1][0]).toMatchObject({
      userId: null,
      username: 'deleted user',
      scope: 'attendee',
      change: null,
    })
  })

  it('retries a foreign key failure once and logs a second failure', async () => {
    const { app, createMock } = await setupApp()
    createMock.mockRejectedValue(foreignKeyError())
    const errorSpy = vi.spyOn(app.log, 'error').mockReturnValue(undefined)
    app.post('/items', permission('itemsCreate'), async () => ({}))

    await app.inject({ method: 'POST', url: '/items' })

    await vi.waitFor(() => {
      expect(errorSpy).toHaveBeenCalledTimes(1)
    })
    expect(createMock).toHaveBeenCalledTimes(2)
  })

  it('retries without the view when its group was deleted meanwhile', async () => {
    const { app, createMock } = await setupApp(7)
    createMock.mockRejectedValueOnce(
      Object.assign(
        new Error(
          'Cannot add or update a child row: CONSTRAINT `auditLog_viewAsGroupId_permissionGroups_id_fkey` FOREIGN KEY (`viewAsGroupId`)',
        ),
        { code: 'ER_NO_REFERENCED_ROW_2' },
      ),
    )
    const errorSpy = vi.spyOn(app.log, 'error').mockReturnValue(undefined)
    app.post('/items', permission('itemsCreate'), async () => ({}))

    await app.inject({ method: 'POST', url: '/items' })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(2)
    })
    expect(createMock.mock.calls[0][0]).toMatchObject({ viewAsGroupId: 7 })
    expect(createMock.mock.calls[1][0]).toMatchObject({ viewAsGroupId: null })
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('stores the pattern of the route without the query string', async () => {
    const { app, createMock } = await setupApp()
    app.put('/items/:id', permission('itemsEdit'), async () => ({}))

    await app.inject({ method: 'PUT', url: '/items/5?secret=1' })

    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
    expect(createMock.mock.calls[0][0].url).toBe('/items/:id')
  })
})
