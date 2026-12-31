import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import isDuplicateEntry from '../isDuplicateEntry'
import PermissionGroupChangedError from '../../services/permissionGroups/PermissionGroupChangedError'
import { randomUUID } from 'node:crypto'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import PermissionsTestRepository from '~/tests/db/repositories/PermissionsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('PermissionGroupsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: PermissionGroupsTestRepository
  let permissionsRepository: PermissionsTestRepository
  let usersRepository: UsersTestRepository

  const routeNamesOf = async (groupId: number) => {
    const permissions = await permissionsRepository.findByGroupId(groupId)
    return (permissions ?? []).map((entry) => entry.routeName).sort()
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new PermissionGroupsTestRepository(drizzleSetup.db)
    permissionsRepository = new PermissionsTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should find all permission groups', async () => {
    const g1 = await repository.seedEntry()
    const g2 = await repository.seedEntry()

    const groups = await repository.findAll()
    const foundEntries = groups.filter((entry) => {
      return entry.name === g1.name || entry.name === g2.name
    })
    expect(foundEntries).toHaveLength(2)
  })

  it('should find every group with its sorted permissions and its number of users', async () => {
    const helpers = await repository.seedEntry()
    const empty = await repository.seedEntry()
    await permissionsRepository.seedEntry({
      permissionGroupId: helpers.id,
      routeName: 'timetableEdit',
    })
    await permissionsRepository.seedEntry({
      permissionGroupId: helpers.id,
      routeName: 'timetableCreate',
    })
    await usersRepository.seedEntry({ permissionGroupId: helpers.id })
    await usersRepository.seedEntry({ permissionGroupId: helpers.id })

    const groups = await repository.findAllWithPermissions()

    expect(groups.find((entry) => entry.id === helpers.id)).toEqual({
      id: helpers.id,
      name: helpers.name,
      routeNames: ['timetableCreate', 'timetableEdit'],
      userCount: 2,
    })
    expect(groups.find((entry) => entry.id === empty.id)).toEqual({
      id: empty.id,
      name: empty.name,
      routeNames: [],
      userCount: 0,
    })
  })

  it('should find a group by its id', async () => {
    const seeded = await repository.seedEntry()

    expect(await repository.findById(seeded.id)).toEqual(seeded)
  })

  it('should return null for an unknown id', async () => {
    expect(await repository.findById(999999)).toBeNull()
  })

  it('should find a group by its name', async () => {
    const seeded = await repository.seedEntry()

    expect(await repository.findByName(seeded.name)).toEqual(seeded)
  })

  it('should return null for an unknown name', async () => {
    expect(await repository.findByName(randomUUID())).toBeNull()
  })

  it('should count the users of a group', async () => {
    const seeded = await repository.seedEntry()
    await usersRepository.seedEntry({ permissionGroupId: seeded.id })
    await usersRepository.seedEntry({ permissionGroupId: seeded.id })

    expect(await repository.countUsers(seeded.id)).toBe(2)
  })

  it('should create a group with its permissions', async () => {
    const name = randomUUID()

    const { id } = await repository.create({ name }, [
      'timetableCreate',
      'timetableEdit',
    ])

    expect(await repository.findById(id)).toEqual({ id, name })
    expect(await routeNamesOf(id)).toEqual(['timetableCreate', 'timetableEdit'])
  })

  it('should create a group without permissions', async () => {
    const { id } = await repository.create({ name: randomUUID() }, [])

    expect(await routeNamesOf(id)).toEqual([])
  })

  it('should rename a group and replace its grantable permissions', async () => {
    const seeded = await repository.seedEntry()
    await permissionsRepository.seedEntry({
      permissionGroupId: seeded.id,
      routeName: 'timetableCreate',
    })
    await permissionsRepository.seedEntry({
      permissionGroupId: seeded.id,
      routeName: 'timetableDelete',
    })
    const name = randomUUID()

    await repository.update(
      seeded.id,
      { name },
      ['timetableCreate', 'timetableEdit'],
      ['timetableCreate', 'timetableEdit', 'timetableDelete'],
      {
        name: seeded.name,
        routeNames: ['timetableDelete', 'timetableCreate'],
      },
    )

    expect(await repository.findById(seeded.id)).toEqual({
      id: seeded.id,
      name,
    })
    expect(await routeNamesOf(seeded.id)).toEqual([
      'timetableCreate',
      'timetableEdit',
    ])
  })

  it('should keep the permissions that are not grantable', async () => {
    const seeded = await repository.seedEntry()
    // seeded for a route that does not exist yet
    await permissionsRepository.seedEntry({
      permissionGroupId: seeded.id,
      routeName: 'profileUpdate',
    })

    const isUpdated = await repository.update(
      seeded.id,
      { name: seeded.name },
      [],
      ['pollVote'],
      { name: seeded.name, routeNames: ['profileUpdate'] },
    )

    // the name stays, which counts as found all the same
    expect(isUpdated).toBe(true)
    expect(await routeNamesOf(seeded.id)).toEqual(['profileUpdate'])
  })

  it('should grant nothing to a group that is gone', async () => {
    const seeded = await repository.seedEntry()
    await repository.remove(seeded.id)

    const isUpdated = await repository.update(
      seeded.id,
      { name: seeded.name },
      ['pollVote'],
      ['pollVote'],
      { name: seeded.name, routeNames: [] },
    )

    expect(isUpdated).toBe(false)
    expect(await routeNamesOf(seeded.id)).toEqual([])
  })

  it('should refuse the name of another group by its unique index', async () => {
    const edited = await repository.seedEntry()
    const other = await repository.seedEntry()

    await expect(
      repository.update(edited.id, { name: other.name }, [], [], {
        name: edited.name,
        routeNames: [],
      }),
    ).rejects.toSatisfy((error) => isDuplicateEntry(error, 'name'))
  })

  it('should not touch the permissions of other groups', async () => {
    const edited = await repository.seedEntry()
    const other = await repository.seedEntry()
    await permissionsRepository.seedEntry({
      permissionGroupId: other.id,
      routeName: 'pollVote',
    })

    await repository.update(
      edited.id,
      { name: edited.name },
      [],
      ['pollVote'],
      {
        name: edited.name,
        routeNames: [],
      },
    )

    expect(await routeNamesOf(other.id)).toEqual(['pollVote'])
  })

  it.each([
    ['a name', { name: 'renamed' }],
    ['a permission', { routeNames: [] }],
  ])(
    'should refuse a group whose %s changed since it was loaded',
    async (_, change) => {
      const seeded = await repository.seedEntry()
      await permissionsRepository.seedEntry({
        permissionGroupId: seeded.id,
        routeName: 'pollVote',
      })

      await expect(
        repository.update(seeded.id, { name: seeded.name }, [], ['pollVote'], {
          name: seeded.name,
          routeNames: ['pollVote'],
          ...change,
        }),
      ).rejects.toBeInstanceOf(PermissionGroupChangedError)
      expect(await routeNamesOf(seeded.id)).toEqual(['pollVote'])
    },
  )

  it('should remove a group together with its permissions', async () => {
    const seeded = await repository.seedEntry()
    await permissionsRepository.seedEntry({
      permissionGroupId: seeded.id,
      routeName: 'pollVote',
    })

    expect(await repository.remove(seeded.id)).toBe(true)
    expect(await repository.findById(seeded.id)).toBeNull()
    expect(await routeNamesOf(seeded.id)).toEqual([])
  })

  it('should report when there was no group to remove', async () => {
    expect(await repository.remove(999999)).toBe(false)
  })
})
