import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import attendeeSource from './attendees'
import { toQuery, uniqueWord } from '~/tests/utils/searchHelpers'

describe('attendeeSource', () => {
  let drizzleSetup: DrizzleSetup
  let users: UsersTestRepository
  let permissionGroups: PermissionGroupsTestRepository
  let groupId: number
  const userIds: number[] = []

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    users = new UsersTestRepository(drizzleSetup.db)
    permissionGroups = new PermissionGroupsTestRepository(drizzleSetup.db)
    groupId = (await permissionGroups.seedEntry()).id
  })

  afterAll(async () => {
    for (const id of userIds) {
      await users.deleteEntry(id)
    }
    await permissionGroups.deleteEntry(groupId)
    await drizzleSetup.stop()
  })

  it('should find an active user by nickname, username and clan tag, in any case', async () => {
    const word = uniqueWord()
    const byNickname = await users.seedEntry({
      permissionGroupId: groupId,
      nickname: `Krümel${word}`,
    })
    const byClan = await users.seedEntry({
      permissionGroupId: groupId,
      clanTag: word.slice(0, 6),
    })
    userIds.push(byNickname.id, byClan.id)

    const nicknameHits = await attendeeSource.find(
      drizzleSetup.db,
      toQuery(`krümel${word}`),
    )
    expect(nicknameHits).toEqual([
      {
        kind: 'attendee',
        id: String(byNickname.id),
        title: `Krümel${word}`,
        excerpt: null,
        path: `/general/attendees?highlight=${byNickname.id}`,
      },
    ])

    const clanHits = await attendeeSource.find(
      drizzleSetup.db,
      toQuery(word.slice(0, 6)),
    )
    expect(clanHits.map((hit) => hit.id)).toContain(String(byClan.id))
    // the username is shown when there is no nickname
    expect(clanHits.find((hit) => hit.id === String(byClan.id))?.title).toBe(
      byClan.username,
    )
  })

  it('should not find a user who is not active', async () => {
    const word = uniqueWord()
    const blocked = await users.seedEntry({
      permissionGroupId: groupId,
      nickname: `blocked${word}`,
      status: UserStatus.BLOCKED,
    })
    userIds.push(blocked.id)

    expect(
      await attendeeSource.find(drizzleSetup.db, toQuery(word)),
    ).toHaveLength(0)
  })
})
