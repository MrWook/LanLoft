import { describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import SimulationClient from './SimulationClient'
import type { SimUser } from './simulatedUsers'

const { findById } = vi.hoisted(() => ({ findById: vi.fn() }))

vi.mock('../../db/repository/Users', () => ({
  default: class {
    findById = findById
  },
}))

const user: SimUser = {
  id: 7,
  username: 'sim-07',
  permissionGroupId: 2,
  role: 'attendee',
}

const stored = {
  id: 7,
  username: 'sim-07',
  permissionGroupId: 2,
  isSuper: false,
  isSimulated: true,
  passwordChangedAt: null,
}

const build = () => {
  const inject = vi.fn().mockResolvedValue({
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: '{"ok":true}',
  })
  const fastify = {
    db: {},
    inject,
    jwt: { sign: vi.fn().mockReturnValue('token') },
    config: { APP_STATIC: { jwt: { expiresInDays: 1, cookieName: 'jwt' } } },
  } as unknown as FastifyInstance
  return { client: new SimulationClient(fastify), inject }
}

describe('SimulationClient', () => {
  it('signs for a simulated user and sends the request', async () => {
    findById.mockResolvedValue(stored)
    const { client, inject } = build()

    const response = await client.request(user, { method: 'GET', url: '/x' })

    expect(response).toEqual({ statusCode: 200, json: { ok: true } })
    expect(inject).toHaveBeenCalledOnce()
  })

  it('skips a user that was promoted to super', async () => {
    findById.mockResolvedValue({ ...stored, isSuper: true })
    const { client, inject } = build()

    const response = await client.request(user, { method: 'GET', url: '/x' })

    expect(response.statusCode).toBe(401)
    expect(inject).not.toHaveBeenCalled()
  })

  it('skips a user that is not simulated', async () => {
    findById.mockResolvedValue({ ...stored, isSimulated: false })
    const { client, inject } = build()

    const response = await client.request(user, { method: 'GET', url: '/x' })

    expect(response.statusCode).toBe(401)
    expect(inject).not.toHaveBeenCalled()
  })

  it('skips a user promoted to super after its token was signed', async () => {
    findById.mockResolvedValue(stored)
    const { client, inject } = build()
    await client.request(user, { method: 'GET', url: '/x' })
    findById.mockResolvedValue({ ...stored, isSuper: true })

    const response = await client.request(user, { method: 'GET', url: '/x' })

    expect(response.statusCode).toBe(401)
    expect(inject).toHaveBeenCalledOnce()
  })
})
