import { vi } from 'vitest'
import UsersRepository from '../../src/db/repository/Users'

// The name lock opens a transaction on fastify.db, which is a stub in the route specs, so the claim runs right away on
// the repository itself. The spec can still check that the name was claimed under the lock.
const mockNameLock = () =>
  vi
    .spyOn(UsersRepository.prototype, 'withNameLock')
    .mockImplementation(async function <T>(
      this: UsersRepository,
      claim: (users: UsersRepository) => Promise<T>,
    ) {
      return await claim(this)
    })

export default mockNameLock
