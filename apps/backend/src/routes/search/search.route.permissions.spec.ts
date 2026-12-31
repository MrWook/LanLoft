import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import BoardPostsTestRepository from '~/tests/db/repositories/BoardPostsTest'
import DownloadsTestRepository from '~/tests/db/repositories/DownloadsTest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import MenuTestRepository from '~/tests/db/repositories/MenuTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import PermissionsTestRepository from '~/tests/db/repositories/PermissionsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import createTestConfig from '~/tests/setup/createTestConfig'
import registerJwt from '~/tests/setup/registerJwt'
import setupFastify from '~/tests/setup/setupFastify'
import { uniqueWord } from '~/tests/utils/searchHelpers'
import authenticationPlugin from '../../fastify/plugins/authenticate/authentication'
import searchRoute from './search.route'

// The route runs on a database of its own with the real permission lookup, so a spec shows which group sees which
// result group of the search.
describe('GET /search permissions', () => {
  let isolated: IsolatedDatabase
  let users: UsersTestRepository
  let permissionGroups: PermissionGroupsTestRepository
  let permissions: PermissionsTestRepository
  let menu: MenuTestRepository
  let posts: BoardPostsTestRepository
  let downloads: DownloadsTestRepository
  let files: FilesTestRepository
  let fileId: number
  let userId: number
  let groupId: number
  const menuIds = new Map<string, number>()
  const postIds: number[] = []
  const downloadIds: number[] = []
  const attendeeIds: number[] = []
  const grantedRoutes: string[] = []

  const setupApp = async () => {
    const app = await setupFastify({ db: isolated.db })
    app.decorate('config', createTestConfig())
    await registerJwt(app)
    await app.register(authenticationPlugin)
    app.register(searchRoute, { prefix: '/search' })
    await app.ready()
    return app
  }

  const searchKinds = async (word: string, isLoggedIn: boolean) => {
    const app = await setupApp()
    const token = app.jwt.sign({
      userId,
      username: 'searcher',
      permissionGroupId: groupId,
      isSuper: false,
    })
    const response = await app.inject({
      method: 'GET',
      url: '/search',
      query: { q: word, language: 'de' },
      headers: isLoggedIn ? { authorization: `Bearer ${token}` } : {},
    })
    expect(response.statusCode).toBe(200)
    return response
      .json<{ groups: { kind: string }[] }>()
      .groups.map((group) => group.kind)
  }

  // The attendee, the board post and the download that hold the word
  const seedMatches = async (word: string) => {
    const attendee = await users.seedEntry({
      permissionGroupId: groupId,
      nickname: `nick-${word}`,
    })
    attendeeIds.push(attendee.id)
    postIds.push((await posts.seedEntry(userId, { title: `Post ${word}` })).id)
    downloadIds.push(
      (
        await downloads.seedEntry({
          name: `Download ${word}`,
          fileId,
          imageId: fileId,
        })
      ).id,
    )
  }

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    users = new UsersTestRepository(isolated.db)
    permissionGroups = new PermissionGroupsTestRepository(isolated.db)
    permissions = new PermissionsTestRepository(isolated.db)
    menu = new MenuTestRepository(isolated.db)
    posts = new BoardPostsTestRepository(isolated.db)
    downloads = new DownloadsTestRepository(isolated.db)
    files = new FilesTestRepository(isolated.db)
    groupId = (await permissionGroups.seedEntry()).id
    userId = (await users.seedEntry({ permissionGroupId: groupId })).id
    fileId = (await files.seedEntry()).id
    // only the entries of the three sources, whatever the migrations seeded
    await menu.deleteAll()
    for (const titleKey of ['attendees', 'board', 'downloads']) {
      menuIds.set(titleKey, (await menu.seedEntry({ titleKey })).id)
    }
  }, ISOLATED_DATABASE_TIMEOUT)

  afterEach(async () => {
    await posts.deleteEntries(postIds.splice(0))
    for (const id of downloadIds.splice(0)) {
      await downloads.deleteEntry(id)
    }
    for (const id of attendeeIds.splice(0)) {
      await users.deleteEntry(id)
    }
    for (const routeName of grantedRoutes.splice(0)) {
      await permissions.deleteEntry(groupId, routeName)
    }
    await menu.activateEntry(menuIds.get('board')!)
  })

  afterAll(async () => {
    await isolated.stop()
  })

  it('should answer a guest the download group only', async () => {
    const word = uniqueWord()
    await seedMatches(word)

    expect(await searchKinds(word, false)).toEqual(['download'])
  })

  it('should answer a user holding attendeesList and boardList the attendee and board groups too', async () => {
    const word = uniqueWord()
    await seedMatches(word)
    for (const routeName of ['attendeesList', 'boardList']) {
      await permissions.seedEntry({ permissionGroupId: groupId, routeName })
      grantedRoutes.push(routeName)
    }

    expect(await searchKinds(word, true)).toEqual([
      'attendee',
      'download',
      'boardPost',
    ])
  })

  it('should answer a user without those permissions the download group only', async () => {
    const word = uniqueWord()
    await seedMatches(word)

    expect(await searchKinds(word, true)).toEqual(['download'])
  })

  it('should hide the group of a deactivated menu entry', async () => {
    const word = uniqueWord()
    await seedMatches(word)
    for (const routeName of ['attendeesList', 'boardList']) {
      await permissions.seedEntry({ permissionGroupId: groupId, routeName })
      grantedRoutes.push(routeName)
    }
    await menu.deactivateEntry(menuIds.get('board')!)

    expect(await searchKinds(word, true)).toEqual(['attendee', 'download'])
  })
})
