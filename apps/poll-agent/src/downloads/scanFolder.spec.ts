import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildMeta, writeMeta } from './downloadMeta'
import { nodeFs } from './folderFs'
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
    expect(scan.foreignFolders).toEqual(new Set([7, 8]))
    expect(scan.looseFiles).toEqual([{ name: 'map.bsp', size: 3 }])
  })

  it('counts no dotfile and no part file as loose, and skips the sidecar of a download', async () => {
    await mkdir(join(folder, '7'))
    await writeFile(join(folder, '7', 'game.zip'), 'abcd')
    await writeMeta(
      nodeFs,
      join(folder, '7'),
      buildMeta(
        {
          downloadId: 7,
          name: 'game.zip',
          size: 4,
          checksum: null,
          source: 'https://lan.example/game.zip',
        },
        null,
      ),
    )
    await writeFile(join(folder, '.hidden'), 'x')
    await writeFile(join(folder, 'big.iso.part'), 'x')
    await writeFile(join(folder, 'map.bsp'), 'xyz')

    const scan = await scanFolder(folder)

    expect(scan.files).toEqual(new Map([[7, [{ name: 'game.zip', size: 4 }]]]))
    expect(scan.agentFolders).toEqual(new Set([7]))
    expect(scan.foreignFolders).toEqual(new Set())
    expect(scan.looseFiles).toEqual([{ name: 'map.bsp', size: 3 }])
  })

  it("counts a folder as the agent's unless its sidecar names another download", async () => {
    const item = {
      downloadId: 3,
      name: 'game.zip',
      size: 4,
      checksum: null,
      source: 'https://lan.example/game.zip',
    }
    await mkdir(join(folder, '4'))
    await writeMeta(nodeFs, join(folder, '4'), buildMeta(item, null))
    await mkdir(join(folder, '5'))
    await writeFile(join(folder, '5', '.meta.json'), '{}')
    await mkdir(join(folder, '6'))
    await mkdir(join(folder, '6', 'maps'))
    await mkdir(join(folder, '9'))

    const scan = await scanFolder(folder)

    // The broken sidecar of 5 is the agent's own, cut off or of an older agent.
    expect(scan.agentFolders).toEqual(new Set([5]))
    expect(scan.foreignFolders).toEqual(new Set([4, 6]))
  })
})
