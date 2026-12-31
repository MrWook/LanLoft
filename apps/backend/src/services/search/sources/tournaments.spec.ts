import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import tournamentSource from './tournaments'
import { toQuery, uniqueWord } from '~/tests/utils/searchHelpers'

describe('tournamentSource', () => {
  let drizzleSetup: DrizzleSetup
  let tournaments: TournamentTestRepository
  let games: GamesTestRepository
  const tournamentIds: number[] = []
  const gameNames: string[] = []

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    tournaments = new TournamentTestRepository(drizzleSetup.db)
    games = new GamesTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    for (const id of tournamentIds) {
      await tournaments.deleteEntry(id)
    }
    for (const name of gameNames) {
      await games.deleteEntry(name)
    }
    await drizzleSetup.stop()
  })

  it('should find a tournament by its name or its game, and a finished one, but not a draft', async () => {
    const word = uniqueWord()
    const game = await games.seedEntry({ name: `Game ${word}` })
    gameNames.push(game.name)
    const byName = await tournaments.seedEntry({
      name: `Cup ${word}`,
      status: TournamentStatus.RUNNING,
    })
    const byGame = await tournaments.seedEntry({
      name: 'Other cup',
      gameName: game.name,
      status: TournamentStatus.REGISTRATION,
    })
    const draft = await tournaments.seedEntry({
      name: `Draft ${word}`,
      status: TournamentStatus.DRAFT,
    })
    const finished = await tournaments.seedEntry({
      name: `Done ${word}`,
      status: TournamentStatus.DONE,
    })
    tournamentIds.push(byName.id, byGame.id, draft.id, finished.id)

    const hits = await tournamentSource.find(drizzleSetup.db, toQuery(word))

    // the name matches first, by name, then the match by the game
    expect(hits.map((hit) => hit.id)).toEqual([
      String(byName.id),
      String(finished.id),
      String(byGame.id),
    ])
    expect(hits[0].path).toBe(`/gaming/tournaments/${byName.id}`)
    expect(hits[2].excerpt).toBe(`Game ${word}`)
  })
})
