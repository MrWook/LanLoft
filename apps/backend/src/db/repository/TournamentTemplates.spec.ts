import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import TournamentTemplatesTestRepository from '~/tests/db/repositories/TournamentTemplatesTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { TournamentTemplateFields } from '~/src/db/repository/TournamentTemplates'

describe('TournamentTemplatesRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: TournamentTemplatesTestRepository
  let gamesRepository: GamesTestRepository

  // The specs share one database and run in parallel, so every test looks only at the templates it created and
  // removes them again
  let createdIds: number[] = []
  let createdGameNames: string[] = []

  const fieldsOf = (
    overwrite?: Partial<TournamentTemplateFields>,
  ): TournamentTemplateFields => ({
    name: `template-${crypto.randomUUID()}`,
    gameName: null,
    mode: TournamentMode.SINGLE_ELIMINATION,
    teamSize: 2,
    minTeamSize: 1,
    maxTeams: 8,
    description: 'someDescription',
    rules: 'someRules',
    settings: { bestOf: 3 },
    startOffsetMinutes: 120,
    ...overwrite,
  })

  const createTemplate = async (
    overwrite?: Partial<TournamentTemplateFields>,
  ) => {
    const fields = fieldsOf(overwrite)
    const result = await repository.create(fields, new Date())
    if (result.status !== 'created') {
      throw new Error('The template should have been created')
    }
    createdIds.push(result.id)
    return { id: result.id, fields }
  }

  const findOwn = async () =>
    (await repository.findAll()).filter((row) => createdIds.includes(row.id))

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new TournamentTemplatesTestRepository(drizzleSetup.db)
    gamesRepository = new GamesTestRepository(drizzleSetup.db)
  })

  afterEach(async () => {
    for (const id of createdIds) {
      await repository.deleteEntry(id)
    }
    for (const name of createdGameNames) {
      await gamesRepository.deleteEntry(name)
    }
    createdIds = []
    createdGameNames = []
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should store a template and list it with its settings and offset', async () => {
    const { id, fields } = await createTemplate({ name: 'b template' })

    expect(await findOwn()).toEqual([{ id, ...fields }])
  })

  it('should list the templates by name', async () => {
    const second = await createTemplate({ name: 'zz-second' })
    const first = await createTemplate({ name: 'aa-first' })

    expect((await findOwn()).map((row) => row.id)).toEqual([
      first.id,
      second.id,
    ])
  })

  it('should answer a taken name instead of throwing', async () => {
    const { fields } = await createTemplate()

    expect(await repository.create(fields, new Date())).toEqual({
      status: 'nameTaken',
    })
  })

  it('should answer a game that is gone instead of throwing', async () => {
    const { id, fields } = await createTemplate()

    expect(
      await repository.create(
        fieldsOf({ gameName: `gone-${crypto.randomUUID()}` }),
        new Date(),
      ),
    ).toEqual({ status: 'gameMissing' })
    expect(
      await repository.update(id, {
        ...fields,
        gameName: `gone-${crypto.randomUUID()}`,
      }),
    ).toBe('gameMissing')
  })

  it('should rename a template and refuse the name of another one', async () => {
    const first = await createTemplate()
    const second = await createTemplate()

    expect(
      await repository.update(first.id, { ...first.fields, name: 'renamed' }),
    ).toBe('updated')
    expect(
      await repository.update(first.id, {
        ...first.fields,
        name: second.fields.name,
      }),
    ).toBe('nameTaken')
    expect((await findOwn()).find((row) => row.id === first.id)?.name).toBe(
      'renamed',
    )
  })

  it('should count a save that changes nothing as updated and an unknown id as not found', async () => {
    const { id, fields } = await createTemplate()

    expect(await repository.update(id, fields)).toBe('updated')
    expect(await repository.update(2147483000, fields)).toBe('notFound')
  })

  it('should remove a template once', async () => {
    const { id } = await createTemplate()

    expect(await repository.remove(id)).toBe(true)
    expect(await repository.remove(id)).toBe(false)
    expect(await findOwn()).toEqual([])
  })

  it('should keep the template when its game is removed', async () => {
    const game = await gamesRepository.seedEntry()
    createdGameNames.push(game.name)
    const { id } = await createTemplate({ gameName: game.name })

    await gamesRepository.deleteEntry(game.name)

    expect(await findOwn()).toMatchObject([{ id, gameName: null }])
  })
})
