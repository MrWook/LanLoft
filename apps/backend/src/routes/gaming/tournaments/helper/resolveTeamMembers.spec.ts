import { describe, expect, it, vi } from 'vitest'
import UsersRepository from '../../../../db/repository/Users'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { storedUser } from '../../../../../tests/tournament/routeHarness'
import resolveTeamMembers from './resolveTeamMembers'

const resolve = async (members: Parameters<typeof resolveTeamMembers>[1]) => {
  const fastify = await setupFastify()
  return await resolveTeamMembers(fastify, members, 'tournamentTeamAdd')
}

describe('resolveTeamMembers', () => {
  it('should turn usernames into user ids and keep the order', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockImplementation(
      async (username) =>
        storedUser({ id: username === 'alice' ? 21 : 22, username }),
    )

    await expect(
      resolve([{ username: 'bob' }, { username: 'alice' }]),
    ).resolves.toEqual([{ userId: 22 }, { userId: 21 }])
  })

  it('should trim the name of a guest', async () => {
    const findByUsernameMock = vi.spyOn(
      UsersRepository.prototype,
      'findByUsername',
    )

    await expect(resolve([{ guestName: '  Carol ' }])).resolves.toEqual([
      { guestName: 'Carol' },
    ])
    expect(findByUsernameMock).not.toHaveBeenCalled()
  })

  it('should refuse a username no user has', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByUsername').mockResolvedValue(
      null,
    )

    await expect(resolve([{ username: 'nobody' }])).rejects.toMatchObject({
      code: 'userNotFound',
    })
  })
})
