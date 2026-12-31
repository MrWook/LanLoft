import { describe, expect, it, vi } from 'vitest'
import type { FastifyRequest } from 'fastify'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import type { JwtContent } from '../../../types'
import findRequestUser from './findRequestUser'

const db = {} as MySql2Database

const token: JwtContent = {
  userId: 5,
  username: 'user1',
  permissionGroupId: 2,
  isSuper: false,
  passwordChangedAt: null,
  aud: 'aud',
  sub: 'sub',
  iat: 1,
  exp: 2,
}

const session = {
  username: 'user1',
  status: UserStatus.ACTIVE,
  permissionGroupId: 2,
  isSuper: false,
  mustChangePassword: false,
  passwordChangedAt: null as Date | null,
}

const requestOf = (jwtVerify: () => Promise<JwtContent>) =>
  ({ jwtVerify }) as unknown as FastifyRequest

const validRequest = () => requestOf(vi.fn().mockResolvedValue(token))

describe('findRequestUser', () => {
  it('should return the user of a valid token with the group and super flag of now', async () => {
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      ...session,
      permissionGroupId: 3,
      isSuper: true,
    })

    await expect(findRequestUser(db, validRequest())).resolves.toEqual({
      userId: 5,
      permissionGroupId: 3,
      isSuper: true,
    })
  })

  it('should return null when the token is missing or invalid', async () => {
    const findSessionMock = vi.spyOn(UsersRepository.prototype, 'findSession')
    const request = requestOf(vi.fn().mockRejectedValue(new Error('no token')))

    await expect(findRequestUser(db, request)).resolves.toBeNull()
    expect(findSessionMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a deleted user', null],
    ['a blocked user', { ...session, status: UserStatus.BLOCKED }],
    // the password was changed after the token was issued
    [
      'an outdated token',
      { ...session, passwordChangedAt: new Date('2026-11-20T10:00:00.000Z') },
    ],
    [
      'a user who must change the password',
      { ...session, mustChangePassword: true },
    ],
  ])('should return null for %s', async (_name, stored) => {
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue(stored)

    await expect(findRequestUser(db, validRequest())).resolves.toBeNull()
  })
})
