import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import SponsorsTestRepository from '~/tests/db/repositories/SponsorsTest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import isReferencedRow from '../isReferencedRow'

describe('SponsorsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: SponsorsTestRepository
  let files: FilesTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new SponsorsTestRepository(drizzleSetup.db)
    files = new FilesTestRepository(drizzleSetup.db)
  })

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await repository.deleteAll()
    await drizzleSetup.stop()
  })

  it('should find the link of a sponsor, null without one and undefined for an unknown one', async () => {
    const linked = await repository.seedEntry({ link: 'https://a.example' })
    const unlinked = await repository.seedEntry({ link: null })

    expect(await repository.findLink(linked.id)).toBe('https://a.example')
    expect(await repository.findLink(unlinked.id)).toBeNull()
    expect(await repository.findLink(unlinked.id + 1000)).toBeUndefined()
  })

  it('should list the sponsors by position with the path of the logo', async () => {
    const logo = await files.seedEntry({ filePath: '/files/logo.png' })
    const second = await repository.seedEntry({ name: 'Second', position: 2 })
    const first = await repository.seedEntry({
      name: 'First',
      position: 1,
      logoId: logo.id,
      link: 'https://example.com',
    })

    expect(await repository.list()).toEqual([
      {
        id: first.id,
        name: 'First',
        link: 'https://example.com',
        logoUrl: '/files/logo.png',
      },
      { id: second.id, name: 'Second', link: null, logoUrl: null },
    ])
    await repository.deleteAll()
    await files.deleteEntry(logo.id)
  })

  it('should append a created sponsor at the end', async () => {
    const existing = await repository.seedEntry({ position: 5 })

    const created = await repository.create({ name: 'New', link: null })

    expect(created).toEqual({
      id: expect.any(Number) as number,
      name: 'New',
      link: null,
      logoUrl: null,
    })
    expect((await repository.list()).map(({ id }) => id)).toEqual([
      existing.id,
      created.id,
    ])
    expect((await repository.findPositions())[created.id]).toBe(6)
  })

  it('should create the first sponsor', async () => {
    const created = await repository.create({ name: 'First', link: null })

    expect(await repository.list()).toEqual([
      { id: created.id, name: 'First', link: null, logoUrl: null },
    ])
  })

  it('should edit a sponsor and tell whether it exists', async () => {
    const sponsor = await repository.seedEntry({ name: 'Old' })

    expect(
      await repository.edit(sponsor.id, {
        name: 'New',
        link: 'https://example.com',
      }),
    ).toBe(true)
    // the same values again change no row, the sponsor still exists
    expect(
      await repository.edit(sponsor.id, {
        name: 'New',
        link: 'https://example.com',
      }),
    ).toBe(true)
    expect(await repository.list()).toEqual([
      {
        id: sponsor.id,
        name: 'New',
        link: 'https://example.com',
        logoUrl: null,
      },
    ])
    expect(
      await repository.edit(sponsor.id + 1000, { name: 'x', link: null }),
    ).toBe(false)
  })

  it('should reorder with exactly the ids of the sponsors', async () => {
    const a = await repository.seedEntry({ position: 1 })
    const b = await repository.seedEntry({ position: 2 })
    const c = await repository.seedEntry({ position: 3 })

    expect(await repository.reorder([c.id, a.id, b.id])).toBe('reordered')

    expect((await repository.list()).map(({ id }) => id)).toEqual([
      c.id,
      a.id,
      b.id,
    ])
  })

  it.each([
    ['misses one', (ids: number[]) => ids.slice(1)],
    ['adds an unknown one', (ids: number[]) => [...ids, 999999]],
    ['names one twice', (ids: number[]) => [ids[0], ids[0]]],
  ])('should refuse an order that %s and change nothing', async (_, build) => {
    const a = await repository.seedEntry({ position: 1 })
    const b = await repository.seedEntry({ position: 2 })

    expect(await repository.reorder(build([b.id, a.id]))).toBe('mismatch')

    expect(await repository.findPositions()).toEqual({
      [a.id]: 1,
      [b.id]: 2,
    })
  })

  it('should return the logo of a removed sponsor', async () => {
    const logo = await files.seedEntry({ filePath: '/files/gone.png' })
    const sponsor = await repository.seedEntry({ logoId: logo.id })

    expect(await repository.remove(sponsor.id)).toEqual({
      logo: { id: logo.id, filePath: '/files/gone.png' },
    })

    expect(await repository.list()).toEqual([])
    await files.deleteEntry(logo.id)
  })

  it('should remove a sponsor without a logo and report an unknown one', async () => {
    const sponsor = await repository.seedEntry()

    expect(await repository.remove(sponsor.id)).toEqual({ logo: null })
    expect(await repository.remove(sponsor.id)).toBeNull()
  })

  it('should set a logo and return the one it replaced', async () => {
    const oldLogo = await files.seedEntry({ filePath: '/files/old.png' })
    const newLogo = await files.seedEntry({ filePath: '/files/new.png' })
    const sponsor = await repository.seedEntry()

    expect(await repository.findLogo(sponsor.id)).toEqual({ logo: null })
    expect(await repository.setLogo(sponsor.id, oldLogo.id)).toEqual({
      logo: null,
    })
    expect(await repository.setLogo(sponsor.id, newLogo.id)).toEqual({
      logo: { id: oldLogo.id, filePath: '/files/old.png' },
    })
    expect(await repository.findLogo(sponsor.id)).toEqual({
      logo: { id: newLogo.id, filePath: '/files/new.png' },
    })
    expect(await repository.setLogo(sponsor.id, null)).toEqual({
      logo: { id: newLogo.id, filePath: '/files/new.png' },
    })
    expect((await repository.list())[0].logoUrl).toBeNull()
    expect(await repository.findLogo(sponsor.id + 1000)).toBeNull()
    expect(await repository.setLogo(sponsor.id + 1000, null)).toBeNull()
    await repository.deleteAll()
    await files.deleteEntry(oldLogo.id)
    await files.deleteEntry(newLogo.id)
  })

  it('should refuse to delete the file of a logo in use, so the delete of the file is refused', async () => {
    const logo = await files.seedEntry({ filePath: '/files/logo.png' })
    const sponsor = await repository.seedEntry({ logoId: logo.id })

    const error = await files.remove(logo.id).catch((e: unknown) => e)

    expect(isReferencedRow(error)).toBe(true)
    expect(await repository.findLogo(sponsor.id)).toEqual({
      logo: { id: logo.id, filePath: '/files/logo.png' },
    })
    await repository.deleteAll()
    await files.deleteEntry(logo.id)
  })
})
