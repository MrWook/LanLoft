import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import SponsorsTestRepository from '~/tests/db/repositories/SponsorsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import SponsorClicksRepository from './SponsorClicks'

describe('SponsorClicksRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: SponsorClicksRepository
  let sponsors: SponsorsTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new SponsorClicksRepository(drizzleSetup.db)
    sponsors = new SponsorsTestRepository(drizzleSetup.db)
  })

  beforeEach(async () => {
    await sponsors.deleteAll()
  })

  afterAll(async () => {
    await sponsors.deleteAll()
    await drizzleSetup.stop()
  })

  it('should list only the sponsors with a click', async () => {
    const clicked = await sponsors.seedEntry({ name: 'Clicked' })
    await sponsors.seedEntry({ name: 'Untouched' })
    await repository.count(clicked.id)
    await repository.count(clicked.id)

    expect(await repository.list()).toEqual([
      { sponsorId: clicked.id, count: 2 },
    ])
  })

  it('counts two clicks at once', async () => {
    const sponsor = await sponsors.seedEntry()

    await Promise.all([
      repository.count(sponsor.id),
      repository.count(sponsor.id),
      repository.count(sponsor.id),
    ])

    expect(await repository.list()).toEqual([
      { sponsorId: sponsor.id, count: 3 },
    ])
  })

  it('goes with its sponsor', async () => {
    const sponsor = await sponsors.seedEntry()
    await repository.count(sponsor.id)

    await sponsors.deleteEntry(sponsor.id)

    expect(await repository.list()).toEqual([])
  })

  it('counts nothing for a sponsor deleted after its link was read', async () => {
    const sponsor = await sponsors.seedEntry()
    await sponsors.deleteEntry(sponsor.id)

    expect(await repository.count(sponsor.id)).toBe(false)
    expect(await repository.list()).toEqual([])
  })

  it('clears every count', async () => {
    const first = await sponsors.seedEntry({ name: 'First' })
    const second = await sponsors.seedEntry({ name: 'Second' })
    await repository.count(first.id)
    await repository.count(second.id)

    await repository.clear()

    expect(await repository.list()).toEqual([])
  })
})
