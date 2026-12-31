import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { scanFolder } from './scanFolder'

let folder = ''

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'scan-'))
})
afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

describe('scanFolder', () => {
  it('reads numeric subfolders as downloads and every other file as loose', async () => {
    await mkdir(join(folder, '7'))
    await writeFile(join(folder, '7', 'game.zip'), 'abcd')
    await mkdir(join(folder, '8'))
    await writeFile(join(folder, '8', 'half.zip.part'), 'ab')
    await mkdir(join(folder, 'notes'))
    await writeFile(join(folder, 'map.bsp'), 'xyz')

    const scan = await scanFolder(folder)

    expect(scan.files).toEqual(
      new Map([
        [7, [{ name: 'game.zip', size: 4 }]],
        [8, [{ name: 'half.zip.part', size: 2 }]],
      ]),
    )
    expect(scan.agentFolders).toEqual(new Set())
    expect(scan.looseFiles).toEqual([{ name: 'map.bsp', size: 3 }])
  })

  it('counts no dotfile and no part file as loose, and skips the sidecar of a download', async () => {
    await mkdir(join(folder, '7'))
    await writeFile(join(folder, '7', 'game.zip'), 'abcd')
    await writeFile(join(folder, '7', '.meta.json'), '{}')
    await writeFile(join(folder, '.hidden'), 'x')
    await writeFile(join(folder, 'big.iso.part'), 'x')
    await writeFile(join(folder, 'map.bsp'), 'xyz')

    const scan = await scanFolder(folder)

    expect(scan.files).toEqual(new Map([[7, [{ name: 'game.zip', size: 4 }]]]))
    expect(scan.agentFolders).toEqual(new Set([7]))
    expect(scan.looseFiles).toEqual([{ name: 'map.bsp', size: 3 }])
  })
})
