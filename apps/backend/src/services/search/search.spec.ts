import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import GameInformationTestRepository from '~/tests/db/repositories/GameInformationTest'
import ListsTestRepository from '~/tests/db/repositories/ListsTest'
import TimetableTestRepository from '~/tests/db/repositories/TimetableTest'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import BoardPostsTestRepository from '~/tests/db/repositories/BoardPostsTest'
import DownloadsTestRepository from '~/tests/db/repositories/DownloadsTest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import SeatingTestRepository from '~/tests/db/repositories/SeatingTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import MenuRepository from '../../db/repository/Menu'
import holdsPermission from '../../fastify/plugins/authenticate/holdsPermission'
import search from './search'
import SEARCH_SOURCES from './sources'
import { uniqueWord } from '~/tests/utils/searchHelpers'

vi.mock('../../fastify/plugins/authenticate/holdsPermission')

describe('search', () => {
  let drizzleSetup: DrizzleSetup
  let fastify: FastifyInstance
  const request = {} as FastifyRequest
  let users: UsersTestRepository
  let permissionGroups: PermissionGroupsTestRepository
  let seating: SeatingTestRepository
  let posts: BoardPostsTestRepository
  let downloads: DownloadsTestRepository
  let files: FilesTestRepository
  let groupId: number
  let userId: number
  let fileId: number
  let planId: number
  const postIds: number[] = []
  const extraUserIds: number[] = []
  const downloadIds: number[] = []

  const allMenuKeys = SEARCH_SOURCES.map((source) => source.menuKey)
  const mockMenu = (keys: string[]) =>
    vi
      .spyOn(MenuRepository.prototype, 'findActiveEntries')
      .mockResolvedValue(
        keys.map((titleKey) => ({ titleKey })) as Awaited<
          ReturnType<MenuRepository['findActiveEntries']>
        >,
      )
  const mockPermissions = (held: string[]) =>
    vi
      .mocked(holdsPermission)
      .mockImplementation(async (_fastify, _request, name) =>
        held.includes(name),
      )

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    fastify = { db: drizzleSetup.db } as FastifyInstance
    users = new UsersTestRepository(drizzleSetup.db)
    permissionGroups = new PermissionGroupsTestRepository(drizzleSetup.db)
    seating = new SeatingTestRepository(drizzleSetup.db)
    posts = new BoardPostsTestRepository(drizzleSetup.db)
    downloads = new DownloadsTestRepository(drizzleSetup.db)
    files = new FilesTestRepository(drizzleSetup.db)
    groupId = (await permissionGroups.seedEntry()).id
    userId = (await users.seedEntry({ permissionGroupId: groupId })).id
    fileId = (await files.seedEntry()).id
    planId = (await seating.seedPlan({ isActive: true })).id
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    await posts.deleteEntries(postIds)
    for (const id of downloadIds) {
      await downloads.deleteEntry(id)
    }
    await files.deleteEntry(fileId)
    await seating.deletePlan(planId)
    for (const id of extraUserIds) {
      await users.deleteEntry(id)
    }
    await users.deleteEntry(userId)
    await permissionGroups.deleteEntry(groupId)
    await drizzleSetup.stop()
  })

  it('should answer no groups for a text under two characters after trimming', async () => {
    mockMenu(allMenuKeys)
    mockPermissions([])

    expect(
      await search(fastify, request, { q: ' a ', language: 'de' }),
    ).toEqual({ groups: [] })
  })

  it('should give the attendee and board groups only to a group holding attendeesList and boardList', async () => {
    const word = uniqueWord()
    const nick = await users.seedEntry({
      permissionGroupId: groupId,
      nickname: `nick-${word}`,
    })
    extraUserIds.push(nick.id)
    postIds.push((await posts.seedEntry(userId, { title: `Post ${word}` })).id)
    mockMenu(allMenuKeys)

    mockPermissions([])
    const guestGroups = (
      await search(fastify, request, { q: word, language: 'de' })
    ).groups.map((group) => group.kind)
    expect(guestGroups).toEqual([])

    mockPermissions(['attendeesList', 'boardList'])
    const { groups } = await search(fastify, request, {
      q: word,
      language: 'de',
    })
    expect(groups.map((group) => group.kind)).toEqual(['attendee', 'boardPost'])
  })

  it('should give no board group for an admin when the board menu entry is inactive', async () => {
    const word = uniqueWord()
    postIds.push((await posts.seedEntry(userId, { title: `Post ${word}` })).id)
    mockPermissions(['attendeesList', 'boardList'])

    mockMenu(allMenuKeys.filter((key) => key !== 'board'))
    const hidden = await search(fastify, request, { q: word, language: 'de' })
    expect(hidden.groups).toEqual([])

    mockMenu(allMenuKeys)
    const shown = await search(fastify, request, { q: word, language: 'de' })
    expect(shown.groups.map((group) => group.kind)).toEqual(['boardPost'])
  })

  it('should find the seat of an occupant for a guest by the username', async () => {
    const word = uniqueWord()
    const { seatIds } = await seating.seedTable(planId, {
      seats: [{ side: SeatingSide.LEFT, position: 1, label: 'Q1' }],
    })
    const sitter = await users.seedEntry({
      permissionGroupId: groupId,
      username: `sitter-${word}`,
    })
    await seating.seatUser(seatIds[0], sitter.id)
    mockMenu(allMenuKeys)
    mockPermissions([])

    const { groups } = await search(fastify, request, {
      q: word,
      language: 'de',
    })

    expect(groups).toHaveLength(1)
    expect(groups[0].kind).toBe('seat')
    expect(groups[0].hits[0].path).toBe(`/general/seating?seat=${seatIds[0]}`)
    await users.deleteEntry(sitter.id)
  })

  it('should answer five of six matching downloads, those with the match in the name first', async () => {
    const word = uniqueWord()
    for (let index = 0; index < 5; index++) {
      const entry = await downloads.seedEntry({
        name: `a${index}-${uniqueWord()}`,
        description: word,
        fileId,
        imageId: fileId,
      })
      downloadIds.push(entry.id)
    }
    const byName = await downloads.seedEntry({
      name: `zzz-${word}`,
      description: null,
      fileId,
      imageId: fileId,
    })
    downloadIds.push(byName.id)
    mockMenu(allMenuKeys)
    mockPermissions([])

    const { groups } = await search(fastify, request, {
      q: word,
      language: 'de',
    })

    expect(groups).toHaveLength(1)
    expect(groups[0].hits).toHaveLength(5)
    expect(groups[0].hits[0].id).toBe(String(byName.id))
  })

  it('should find the public pages for a guest but no attendee or board post', async () => {
    const word = uniqueWord()
    const gameInformation = new GameInformationTestRepository(drizzleSetup.db)
    const tournaments = new TournamentTestRepository(drizzleSetup.db)
    const lists = new ListsTestRepository(drizzleSetup.db)
    const timetable = new TimetableTestRepository(drizzleSetup.db)
    const nick = await users.seedEntry({
      permissionGroupId: groupId,
      nickname: `nick-${word}`,
    })
    extraUserIds.push(nick.id)
    postIds.push((await posts.seedEntry(userId, { title: `Post ${word}` })).id)
    const download = await downloads.seedEntry({
      name: `dl-${word}`,
      description: null,
      fileId,
      imageId: fileId,
    })
    downloadIds.push(download.id)
    const game = await gameInformation.seedEntry({
      name: `game ${word}`,
      slug: `game-${word}`,
      language: 'de',
    })
    const tournament = await tournaments.seedEntry({
      name: `cup ${word}`,
      status: TournamentStatus.RUNNING,
    })
    const rule = await lists.seedEntry({ language: 'de', text: `rule ${word}` })
    const entry = await timetable.seedEntry({ title: `slot ${word}` })
    mockMenu(allMenuKeys)
    mockPermissions([])

    const { groups } = await search(fastify, request, {
      q: word,
      language: 'de',
    })

    expect(groups.map((group) => group.kind)).toEqual([
      'game',
      'tournament',
      'rule',
      'download',
      'timetable',
    ])
    await gameInformation.deleteEntry(game.id)
    await tournaments.deleteEntry(tournament.id)
    await lists.deleteEntry(rule.id)
    await timetable.deleteEntry(entry.id)
  })
})
