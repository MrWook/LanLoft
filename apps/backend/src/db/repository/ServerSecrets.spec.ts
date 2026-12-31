import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import ServerSecretsTestRepository from '~/tests/db/repositories/ServerSecretsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('ServerSecretsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: ServerSecretsTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new ServerSecretsTestRepository(drizzleSetup.db)
  })

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should store and return the created value on an empty table', async () => {
    expect(await repository.findOrCreate('secret', () => 'first')).toBe('first')
  })

  it('should return the stored value and not create another one', async () => {
    await repository.findOrCreate('secret', () => 'first')

    expect(await repository.findOrCreate('secret', () => 'second')).toBe(
      'first',
    )
  })

  it('should keep the values of different names apart', async () => {
    await repository.findOrCreate('one', () => 'a')

    expect(await repository.findOrCreate('two', () => 'b')).toBe('b')
  })
})
