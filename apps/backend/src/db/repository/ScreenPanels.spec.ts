import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import ScreenPanelsTestRepository from '~/tests/db/repositories/ScreenPanelsTest'
import FilesTestRepository from '~/tests/db/repositories/FilesTest'
import SettingsTestRepository from '~/tests/db/repositories/SettingsTest'
import filesTable from '~/src/db/schema/independent/files'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

const SETTING = 'screenPanels'

describe('ScreenPanelsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: ScreenPanelsTestRepository
  let files: FilesTestRepository
  let settings: SettingsTestRepository

  const seedSetting = async (value: string) => {
    await settings.deleteEntry(SETTING)
    await settings.seedEntry({ name: SETTING, value })
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new ScreenPanelsTestRepository(drizzleSetup.db)
    files = new FilesTestRepository(drizzleSetup.db)
    settings = new SettingsTestRepository(drizzleSetup.db)
  })

  beforeEach(async () => {
    await repository.deleteAll()
  })

  afterAll(async () => {
    await repository.deleteAll()
    await settings.deleteEntry(SETTING)
    await drizzleSetup.stop()
  })

  it('creates a panel with a text', async () => {
    const panel = await repository.create({
      title: 'Wi-Fi',
      markup: '**SSID** LanLoft',
      showFrom: '2026-12-23T18:00:00.000Z',
      showUntil: null,
    })

    expect(await repository.list()).toEqual([
      {
        id: panel.id,
        title: 'Wi-Fi',
        markup: '**SSID** LanLoft',
        imageUrl: null,
        showFrom: '2026-12-23T18:00:00.000Z',
        showUntil: null,
      },
    ])
    expect(panel).toEqual((await repository.list()).at(0))
  })

  it('answers the create with the times as stored', async () => {
    // the column keeps whole seconds, and the offset turns into UTC
    const panel = await repository.create({
      title: 'Wi-Fi',
      markup: null,
      showFrom: '2026-12-23T19:00:00.250+01:00',
      showUntil: '2026-12-24T08:00:00.000Z',
    })

    expect(panel).toEqual({
      id: panel.id,
      title: 'Wi-Fi',
      markup: null,
      imageUrl: null,
      showFrom: '2026-12-23T18:00:00.000Z',
      showUntil: '2026-12-24T08:00:00.000Z',
    })
    expect(await repository.list()).toEqual([panel])
  })

  it('lists the panels in the order they were created with the path of the image', async () => {
    const image = await files.seedEntry({ filePath: '/files/hall.webp' })
    const first = await repository.seedEntry({
      title: 'Hall',
      markup: null,
      imageFileId: image.id,
    })
    const second = await repository.seedEntry({
      title: 'Quiet hours',
      showUntil: new Date('2026-12-24T08:00:00.000Z'),
    })

    expect(await repository.list()).toEqual([
      {
        id: first.id,
        title: 'Hall',
        markup: null,
        imageUrl: '/files/hall.webp',
        showFrom: null,
        showUntil: null,
      },
      {
        id: second.id,
        title: 'Quiet hours',
        markup: 'SSID LanLoft',
        imageUrl: null,
        showFrom: null,
        showUntil: '2026-12-24T08:00:00.000Z',
      },
    ])
    await repository.deleteAll()
    await files.deleteEntry(image.id)
  })

  it('names the ids that exist', async () => {
    const panel = await repository.seedEntry()

    expect(await repository.existingIds([panel.id, panel.id + 1000])).toEqual([
      panel.id,
    ])
    expect(await repository.existingIds([])).toEqual([])
  })

  it('updates a panel and reports an unknown one', async () => {
    const panel = await repository.seedEntry()
    const body = {
      title: 'Wi-Fi 2',
      markup: null,
      showFrom: null,
      showUntil: '2026-12-24T08:00:00.000Z',
    }

    expect(await repository.update(panel.id, body)).toBe(true)
    // the same values again change no row, the panel still exists
    expect(await repository.update(panel.id, body)).toBe(true)
    expect(await repository.update(panel.id + 1000, body)).toBe(false)
    expect(await repository.findRow(panel.id)).toEqual(
      expect.objectContaining({
        title: 'Wi-Fi 2',
        markup: null,
        showUntil: new Date('2026-12-24T08:00:00.000Z'),
      }),
    )
  })

  it('sets and replaces the image, returning the replaced file', async () => {
    const panel = await repository.seedEntry()
    const first = await files.seedEntry({ filePath: '/files/first.png' })
    const second = await files.seedEntry({ filePath: '/files/second.png' })

    expect(await repository.setImage(panel.id, first.id)).toEqual({
      image: null,
    })
    expect(await repository.findImage(panel.id)).toEqual({
      image: { id: first.id, filePath: '/files/first.png' },
    })
    expect(await repository.setImage(panel.id, second.id)).toEqual({
      image: { id: first.id, filePath: '/files/first.png' },
    })
    expect(await repository.setImage(panel.id, null)).toEqual({
      image: { id: second.id, filePath: '/files/second.png' },
    })
    expect(await repository.setImage(panel.id + 1000, null)).toBeNull()
    expect(await repository.findImage(panel.id + 1000)).toBeNull()
    await files.deleteEntry(first.id)
    await files.deleteEntry(second.id)
  })

  it('drops the entry from the setting on delete', async () => {
    const image = await files.seedEntry({ filePath: '/files/panel.png' })
    const panel = await repository.seedEntry({ imageFileId: image.id })
    const other = await repository.seedEntry()
    await seedSetting(`nowNext,custom:${panel.id},custom:${other.id}`)

    expect(await repository.remove(panel.id)).toEqual({
      image: { id: image.id, filePath: '/files/panel.png' },
    })

    expect(await settings.findValue(SETTING)).toBe(`nowNext,custom:${other.id}`)
    expect(await repository.findRow(panel.id)).toBeUndefined()
    expect(await repository.remove(panel.id)).toBeNull()
    await files.deleteEntry(image.id)
  })

  it('reads the id of an entry as a number on delete', async () => {
    const panel = await repository.seedEntry()
    await seedSetting(`custom:00${panel.id},nowNext`)

    await repository.remove(panel.id)

    expect(await settings.findValue(SETTING)).toBe('nowNext')
  })

  it('removes all panels, their image files and the custom entries of the setting', async () => {
    const image = await files.seedEntry({ filePath: '/files/all.png' })
    const panel = await repository.seedEntry({ imageFileId: image.id })
    await repository.seedEntry()
    await seedSetting(`custom:${panel.id},nowNext,tournaments`)

    const paths = await repository.removeAll()

    expect(paths).toEqual(['/files/all.png'])
    expect(await repository.list()).toEqual([])
    expect(
      await drizzleSetup.db
        .select()
        .from(filesTable)
        .where(eq(filesTable.id, image.id)),
    ).toEqual([])
    expect(await settings.findValue(SETTING)).toBe('nowNext,tournaments')
  })

  it('leaves an empty setting when it named custom panels only', async () => {
    const panel = await repository.seedEntry()
    await seedSetting(`custom:${panel.id}`)

    await repository.removeAll()

    // the screen falls back to its default panels for an empty setting
    expect(await settings.findValue(SETTING)).toBe('')
  })
})
