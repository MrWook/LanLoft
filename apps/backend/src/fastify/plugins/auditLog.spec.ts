import { describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import registerMultipart from '../../../tests/setup/registerMultipart'
import AuditLogRepository from '../../db/repository/AuditLog'
import { auditRequest } from '../../services/auditLog/auditContext'
import pluginAuditLog from './auditLog'

const setupApp = async () => {
  const app = await setupFastify()
  // stands in for the authentication hook
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 7,
      username: 'alice',
      exp: new Date(),
      permissionGroupId: 1,
      isSuper: false,
    }
  })
  await registerMultipart(app)
  await app.register(pluginAuditLog)
  const createMock = vi
    .spyOn(AuditLogRepository.prototype, 'create')
    .mockResolvedValue(undefined)
  return { app, createMock }
}

const permission = (name: string) => ({
  config: { name, isPermissionNeeded: true },
})

const settle = () => new Promise((resolve) => setTimeout(resolve, 30))

describe('auditLog plugin', () => {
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

    await app.inject({ method: 'GET', url: '/read' })
    await app.inject({ method: 'POST', url: '/open' })
    await app.inject({ method: 'POST', url: '/optout' })
    await settle()

    expect(createMock).not.toHaveBeenCalled()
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

  it('logs nothing for a status of 400 or more', async () => {
    const { app, createMock } = await setupApp()
    app.post('/denied', permission('denied'), async () => {
      throw app.customErrors.accessDenied()
    })
    app.post('/broken', permission('broken'), async () => {
      throw new Error('boom')
    })

    const denied = await app.inject({ method: 'POST', url: '/denied' })
    const broken = await app.inject({ method: 'POST', url: '/broken' })
    await settle()

    expect(denied.statusCode).toBeGreaterThanOrEqual(400)
    expect(broken.statusCode).toBe(500)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('answers unchanged when the write fails', async () => {
    const { app, createMock } = await setupApp()
    createMock.mockRejectedValue(new Error('gone away'))
    const errorSpy = vi.spyOn(app.log, 'error').mockReturnValue(undefined)
    app.post('/items', permission('itemsCreate'), async () => ({ id: 1 }))

    const response = await app.inject({ method: 'POST', url: '/items' })
    await settle()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 1 })
    expect(errorSpy).toHaveBeenCalledTimes(1)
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

  it('does not wait for the write', async () => {
    const { app, createMock } = await setupApp()
    createMock.mockReturnValue(new Promise<void>(() => undefined))
    app.post('/items', permission('itemsCreate'), async () => ({}))

    const response = await app.inject({ method: 'POST', url: '/items' })

    expect(response.statusCode).toBe(200)
    await vi.waitFor(() => {
      expect(createMock).toHaveBeenCalledTimes(1)
    })
  })
})
