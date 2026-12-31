import { describe, expect, it, vi } from 'vitest'
import type { FastifyRequest } from 'fastify'
import type { JwtContent } from '../../../../types'
import getRequestUser from './getRequestUser'

const user: JwtContent = {
  userId: 5,
  username: 'user1',
  permissionGroupId: 2,
  isSuper: false,
  aud: 'aud',
  sub: 'sub',
  iat: 1,
  exp: 2,
}

const requestOf = (jwtVerify: () => Promise<JwtContent>) =>
  ({ jwtVerify }) as unknown as FastifyRequest

describe('getRequestUser', () => {
  it('should return the user of a valid token', async () => {
    const request = requestOf(vi.fn().mockResolvedValue(user))

    await expect(getRequestUser(request)).resolves.toEqual(user)
  })

  it('should return null when the token is missing or invalid', async () => {
    const request = requestOf(vi.fn().mockRejectedValue(new Error('no token')))

    await expect(getRequestUser(request)).resolves.toBeNull()
  })
})
