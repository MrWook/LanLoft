import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import GameInformationTestRepository from '~/tests/db/repositories/GameInformationTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import gameSource from './games'
import { toQuery, uniqueWord } from '~/tests/utils/searchHelpers'

describe('gameSource', () => {
  let drizzleSetup: DrizzleSetup
  let gameInformation: GameInformationTestRepository
  const ids: number[] = []

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    gameInformation = new GameInformationTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    for (const id of ids) {
      await gameInformation.deleteEntry(id)
    }
    await drizzleSetup.stop()
  })

  it('should find a game of the language by its name and link its slug', async () => {
    const word = uniqueWord()
    const german = await gameInformation.seedEntry({
      name: `Zwerge ${word}`,
      slug: `dwarfs-${word}`,
      language: 'de',
    })
    const english = await gameInformation.seedEntry({
      name: `Dwarfs ${word}`,
      slug: `dwarfs-${word}`,
      language: 'en',
    })
    ids.push(german.id, english.id)

    const hits = await gameSource.find(drizzleSetup.db, toQuery(word))

    expect(hits).toEqual([
      {
        kind: 'game',
        id: String(german.id),
        title: `Zwerge ${word}`,
        excerpt: null,
        path: `/gaming/gameInformation/dwarfs-${word}`,
      },
    ])
  })
})
