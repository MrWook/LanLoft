import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import mysql from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import GamesRepository from '~/src/db/repository/Games'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import GameSearchTestRepository from '~/tests/db/repositories/GameSearchTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import { randomUUID } from 'node:crypto'
import { and, eq, inArray } from 'drizzle-orm'
import gameFollowsTable from '~/src/db/schema/gameFollows'
import ScheduledAnnouncementsTestRepository from '~/tests/db/repositories/ScheduledAnnouncementsTest'
import { scheduledAnnouncementTargetsTable } from '~/src/db/schema/scheduledAnnouncements'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import tournamentsTable from '~/src/db/schema/tournament/tournaments'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import DownloadsTestRepository from '~/tests/db/repositories/DownloadsTest'
import TournamentTemplatesTestRepository from '~/tests/db/repositories/TournamentTemplatesTest'
import downloadsTable from '~/src/db/schema/independent/downloads'
import tournamentTemplatesTable from '~/src/db/schema/tournament/tournamentTemplates'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

describe('GamesRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: GamesTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new GamesTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all games', async () => {
    const game1 = await repository.seedEntry()
    const game2 = await repository.seedEntry()

    const games = await repository.findAll()
    const foundEntries = games.filter((entry) => {
      return entry.name === game1.name || entry.name === game2.name
    })
    expect(foundEntries).toHaveLength(2)
  })

  it('should find by name', async () => {
    const seeded = await repository.seedEntry()

    const game = await repository.findByName(seeded.name)

    expect(game?.name).toBe(seeded.name)
  })

  it('should add a game', async () => {
    await repository.add({
      name: 'newGame',
      etiId: 'newEti',
      gamedigId: 'newGd',
    })

    const game = await repository.findByName('newGame')
    expect(game).toBeDefined()
    expect(game?.etiId).toBe('newEti')
  })

  it('should update a game', async () => {
    const seeded = await repository.seedEntry({
      name: 'toUpdate',
      etiId: 'old',
    })

    await repository.update(seeded.name, { etiId: 'new' })

    const game = await repository.findByName(seeded.name)
    expect(game?.etiId).toBe('new')
  })

  it('should remove a game', async () => {
    const seeded = await repository.seedEntry({ name: 'toRemove' })

    const removed = await repository.remove(seeded.name)

    expect(removed).toBe(true)
    expect(await repository.findByName(seeded.name)).toBeNull()
  })

  it('should add many games', async () => {
    const newValues = [
      {
        name: randomUUID() as string,
        etiId: randomUUID(),
        gamedigId: randomUUID(),
      },
      {
        name: randomUUID() as string,
        etiId: randomUUID(),
        gamedigId: randomUUID(),
      },
    ]
    await repository.addMany(newValues)

    const games = await repository.findAll()
    const newlyAddedGames = games.filter((game) =>
      newValues.map((newGame) => newGame.name).includes(game.name),
    )
    expect(newlyAddedGames).toHaveLength(2)
  })

  it('should ignore an empty list when adding many games', async () => {
    // drizzle throws on an insert without values
    await expect(repository.addMany([])).resolves.toBeUndefined()
  })

  it('should merge the source game into the target game', async () => {
    const target = await repository.seedEntry({ etiId: null })
    const source = await repository.seedEntry({ gamedigId: null })

    const result = await repository.merge(target.name, source.name)

    expect(result).toEqual({
      merged: { gamedigId: target.gamedigId, etiId: source.etiId },
    })
    expect(await repository.findByName(target.name)).toEqual({
      name: target.name,
      gamedigId: target.gamedigId,
      etiId: source.etiId,
    })
    expect(await repository.findByName(source.name)).toBeNull()
  })

  it('should move the tournaments of the source game to the target game and leave the others', async () => {
    const target = await repository.seedEntry({ etiId: null })
    const source = await repository.seedEntry({ gamedigId: null })
    const other = await repository.seedEntry()
    const seedTournament = async (gameName: string) => {
      const [{ id }] = await drizzleSetup.db
        .insert(tournamentsTable)
        .values({
          name: randomUUID(),
          gameName,
          mode: TournamentMode.SINGLE_ELIMINATION,
          status: TournamentStatus.DRAFT,
          teamSize: 1,
          minTeamSize: 1,
          startsAt: new Date(),
          description: '',
          rules: '',
          settings: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .$returningId()
      return id
    }
    const gameNameOf = async (id: number) => {
      const [tournament] = await drizzleSetup.db
        .select()
        .from(tournamentsTable)
        .where(eq(tournamentsTable.id, id))
      return tournament.gameName
    }
    const movedId = await seedTournament(source.name)
    const untouchedId = await seedTournament(other.name)

    await repository.merge(target.name, source.name)

    expect(await gameNameOf(movedId)).toBe(target.name)
    expect(await gameNameOf(untouchedId)).toBe(other.name)

    await drizzleSetup.db
      .delete(tournamentsTable)
      .where(inArray(tournamentsTable.id, [movedId, untouchedId]))
    await repository.deleteEntry(other.name)
  })

  it('should move the downloads and tournament templates of the source game to the target game', async () => {
    const target = await repository.seedEntry({ etiId: null })
    const source = await repository.seedEntry({ gamedigId: null })
    const filesRepository = new FilesTestRepository(drizzleSetup.db)
    const downloadsRepository = new DownloadsTestRepository(drizzleSetup.db)
    const templatesRepository = new TournamentTemplatesTestRepository(
      drizzleSetup.db,
    )
    const file = await filesRepository.seedEntry()
    const download = await downloadsRepository.seedEntry({
      fileId: file.id,
      imageId: file.id,
      gameName: source.name,
    })
    const template = await templatesRepository.seedEntry({
      name: randomUUID(),
      gameName: source.name,
    })

    await repository.merge(target.name, source.name)

    const [downloadRow] = await drizzleSetup.db
      .select({ gameName: downloadsTable.gameName })
      .from(downloadsTable)
      .where(eq(downloadsTable.id, download.id))
    const [templateRow] = await drizzleSetup.db
      .select({ gameName: tournamentTemplatesTable.gameName })
      .from(tournamentTemplatesTable)
      .where(eq(tournamentTemplatesTable.id, template.id))
    expect(downloadRow.gameName).toBe(target.name)
    expect(templateRow.gameName).toBe(target.name)

    await downloadsRepository.deleteEntry(download.id)
    await templatesRepository.deleteEntry(template.id)
    await filesRepository.deleteEntry(file.id)
    await repository.deleteEntry(target.name)
  })

  it('should move the game searches of the source game to the target game', async () => {
    const target = await repository.seedEntry({ etiId: null })
    const source = await repository.seedEntry({ gamedigId: null })
    const permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    const usersRepository = new UsersTestRepository(drizzleSetup.db)
    const gameSearchRepository = new GameSearchTestRepository(drizzleSetup.db)
    const permissionGroup = await permissionGroupsRepository.seedEntry()
    const user = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    const searchId = await gameSearchRepository.seedSearch(user.id, {
      gameName: source.name,
    })

    await repository.merge(target.name, source.name)

    expect((await gameSearchRepository.findSearch(searchId))?.gameName).toBe(
      target.name,
    )

    await gameSearchRepository.deleteSearch(searchId)
    await usersRepository.deleteEntry(user.id)
    await permissionGroupsRepository.deleteEntry(permissionGroup.id)
    await repository.deleteEntry(target.name)
  })
  it('should move the follows of the source game to the target game and keep a double follow once', async () => {
    const target = await repository.seedEntry({ etiId: null })
    const source = await repository.seedEntry({ gamedigId: null })
    const permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    const usersRepository = new UsersTestRepository(drizzleSetup.db)
    const permissionGroup = await permissionGroupsRepository.seedEntry()
    const movedUser = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    const doubleUser = await usersRepository.seedEntry({
      permissionGroupId: permissionGroup.id,
    })
    const createdAt = new Date('2026-11-20T10:00:00.000Z')
    await drizzleSetup.db.insert(gameFollowsTable).values([
      { userId: movedUser.id, gameName: source.name, createdAt },
      { userId: doubleUser.id, gameName: source.name, createdAt },
      { userId: doubleUser.id, gameName: target.name, createdAt },
    ])

    await repository.merge(target.name, source.name)

    const follows = await drizzleSetup.db
      .select()
      .from(gameFollowsTable)
      .where(inArray(gameFollowsTable.userId, [movedUser.id, doubleUser.id]))
    expect(
      follows.map((follow) => `${follow.userId}:${follow.gameName}`).sort(),
    ).toEqual(
      [
        `${movedUser.id}:${target.name}`,
        `${doubleUser.id}:${target.name}`,
      ].sort(),
    )

    await drizzleSetup.db
      .delete(gameFollowsTable)
      .where(inArray(gameFollowsTable.userId, [movedUser.id, doubleUser.id]))
    await usersRepository.deleteEntry(movedUser.id)
    await usersRepository.deleteEntry(doubleUser.id)
    await permissionGroupsRepository.deleteEntry(permissionGroup.id)
    await repository.deleteEntry(target.name)
  })

  it('should move the announcement targets of the source game to the target game', async () => {
    const target = await repository.seedEntry({ etiId: null })
    const source = await repository.seedEntry({ gamedigId: null })
    const announcements = new ScheduledAnnouncementsTestRepository(
      drizzleSetup.db,
    )
    const moved = await announcements.seedEntry()
    const double = await announcements.seedEntry()
    await drizzleSetup.db.insert(scheduledAnnouncementTargetsTable).values([
      {
        scheduledAnnouncementId: moved.id,
        kind: AnnouncementTargetKind.GAME,
        targetId: source.id,
      },
      {
        scheduledAnnouncementId: double.id,
        kind: AnnouncementTargetKind.GAME,
        targetId: source.id,
      },
      {
        scheduledAnnouncementId: double.id,
        kind: AnnouncementTargetKind.GAME,
        targetId: target.id,
      },
    ])

    await repository.merge(target.name, source.name)

    const rows = await drizzleSetup.db
      .select()
      .from(scheduledAnnouncementTargetsTable)
      .where(
        and(
          inArray(scheduledAnnouncementTargetsTable.scheduledAnnouncementId, [
            moved.id,
            double.id,
          ]),
          eq(
            scheduledAnnouncementTargetsTable.kind,
            AnnouncementTargetKind.GAME,
          ),
        ),
      )
    expect(
      rows
        .map((row) => `${row.scheduledAnnouncementId}:${row.targetId}`)
        .sort(),
    ).toEqual([`${moved.id}:${target.id}`, `${double.id}:${target.id}`].sort())

    await drizzleSetup.db
      .delete(scheduledAnnouncementTargetsTable)
      .where(
        inArray(scheduledAnnouncementTargetsTable.scheduledAnnouncementId, [
          moved.id,
          double.id,
        ]),
      )
    await repository.deleteEntry(target.name)
  })

  it('should merge a gamedig-only game into an eti-only game', async () => {
    const target = await repository.seedEntry({ gamedigId: null })
    const source = await repository.seedEntry({ etiId: null })

    const result = await repository.merge(target.name, source.name)

    expect(result).toEqual({
      merged: { gamedigId: source.gamedigId, etiId: target.etiId },
    })
    await repository.deleteEntry(target.name)
  })

  it('should take the id of the source in place of an empty one', async () => {
    const target = await repository.seedEntry({ etiId: '' })
    const source = await repository.seedEntry({ gamedigId: null })

    const result = await repository.merge(target.name, source.name)

    expect(result).toEqual({
      merged: { gamedigId: target.gamedigId, etiId: source.etiId },
    })
    await repository.deleteEntry(target.name)
  })

  it('should refuse a missing game and leave the other', async () => {
    const target = await repository.seedEntry({ etiId: null })

    const result = await repository.merge(target.name, randomUUID())

    expect(result).toBe('missing')
    expect(await repository.findByName(target.name)).toMatchObject({
      etiId: null,
    })
    await repository.deleteEntry(target.name)
  })

  it.each([
    ['both games only have a gamedig id', { etiId: null }, { etiId: null }],
    [
      'both games only have an eti id',
      { gamedigId: null },
      { gamedigId: null },
    ],
    ['the target already has both ids', {}, { gamedigId: null }],
  ])('should refuse to merge when %s', async (_, targetIds, sourceIds) => {
    const target = await repository.seedEntry(targetIds)
    const source = await repository.seedEntry(sourceIds)

    const result = await repository.merge(target.name, source.name)

    expect(result).toBe('notMergeable')
    expect(await repository.findByName(source.name)).not.toBeNull()
    await repository.deleteEntry(target.name)
    await repository.deleteEntry(source.name)
  })

  it('should merge one source into only one of two targets merged at once', async () => {
    const pool = mysql.createPool({
      host: process.env.TEST_DB_HOST!,
      port: Number(process.env.TEST_DB_PORT),
      user: process.env.TEST_DB_USER!,
      password: process.env.TEST_DB_PASSWORD!,
      database: process.env.TEST_DB_NAME!,
      connectionLimit: 2,
    })
    // opens both connections up front, so the merges start together
    const connections = await Promise.all(
      Array.from({ length: 2 }, () => pool.getConnection()),
    )
    for (const connection of connections) {
      connection.release()
    }
    const poolRepository = new GamesRepository(drizzle({ client: pool }))
    const firstTarget = await repository.seedEntry({ etiId: null })
    const secondTarget = await repository.seedEntry({ etiId: null })
    const source = await repository.seedEntry({ gamedigId: null })

    try {
      const results = await Promise.all([
        poolRepository.merge(firstTarget.name, source.name),
        poolRepository.merge(secondTarget.name, source.name),
      ])

      expect(results.filter((result) => result === 'missing')).toHaveLength(1)
      const targets = [
        await repository.findByName(firstTarget.name),
        await repository.findByName(secondTarget.name),
      ]
      expect(
        targets.filter((target) => target?.etiId === source.etiId),
      ).toHaveLength(1)
    } finally {
      await pool.end()
      await repository.deleteEntry(firstTarget.name)
      await repository.deleteEntry(secondTarget.name)
    }
  })
})
