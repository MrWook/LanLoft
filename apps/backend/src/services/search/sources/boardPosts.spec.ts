import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import BoardPostsTestRepository from '~/tests/db/repositories/BoardPostsTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import boardPostSource from './boardPosts'
import { toQuery, uniqueWord } from '~/tests/utils/searchHelpers'

describe('boardPostSource', () => {
  let drizzleSetup: DrizzleSetup
  let posts: BoardPostsTestRepository
  let users: UsersTestRepository
  let permissionGroups: PermissionGroupsTestRepository
  let groupId: number
  let userId: number
  const postIds: number[] = []

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    posts = new BoardPostsTestRepository(drizzleSetup.db)
    users = new UsersTestRepository(drizzleSetup.db)
    permissionGroups = new PermissionGroupsTestRepository(drizzleSetup.db)
    groupId = (await permissionGroups.seedEntry()).id
    userId = (await users.seedEntry({ permissionGroupId: groupId })).id
  })

  afterAll(async () => {
    await posts.deleteEntries(postIds)
    await users.deleteEntry(userId)
    await permissionGroups.deleteEntry(groupId)
    await drizzleSetup.stop()
  })

  it('should find open posts by title or body but not a post resolved long ago', async () => {
    const word = uniqueWord()
    const byBody = await posts.seedEntry(userId, {
      title: 'Aaa',
      body: `Left near the ${word} table`,
    })
    const byTitle = await posts.seedEntry(userId, { title: `Zzz ${word}` })
    const old = await posts.seedEntry(userId, {
      title: `Old ${word}`,
      resolvedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    })
    postIds.push(byBody.id, byTitle.id, old.id)

    const hits = await boardPostSource.find(drizzleSetup.db, toQuery(word))

    expect(hits.map((hit) => hit.id)).toEqual([
      String(byTitle.id),
      String(byBody.id),
    ])
    expect(hits[1].excerpt).toBe(`Left near the ${word} table`)
    expect(hits[1].path).toBe(`/general/board?highlight=${byBody.id}`)
  })
})
