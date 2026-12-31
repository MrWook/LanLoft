import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../db/repository/Downloads'
import PermissionsRepository from '../../../db/repository/Permissions'
import UsersRepository from '../../../db/repository/Users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import registerJwt from '../../../../tests/setup/registerJwt'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import createFilePlugin from '../../../fastify/plugins/createFile'
import DownloadAgentState from '../../../helper/DownloadAgentState'
import { AGENT_OFFLINE_AFTER_MS } from '../../../helper/GamedigGameServerPoll'
import listDownloadsRoute from './list.route'
import type { ListDownloadsPayloadSchema } from '@repo/shared/src/api/general/downloads/listDownloads.schema'

const createDownload = (id: number, filename: string) => ({
  id,
  name: `Download ${id}`,
  description: `Description ${id}`,
  fileId: id * 10,
  imageId: id * 10 + 1,
  filename,
  imageName: 'image.png',
  filePath: `/files/${filename}`,
  imagePath: '/images/image.png',
  url: null,
  size: 3,
  checksum: 'a'.repeat(64),
  fetchCount: 7,
  agentFileName: null,
  agentFileSize: null,
  categoryId: null,
  categoryName: null,
  categoryPosition: null,
  gameName: null,
  isMustHave: false,
})

describe('GET /general/downloads/list', () => {
  let publicPath: string

  beforeEach(() => {
    publicPath = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    fs.mkdirSync(path.join(publicPath, 'files'))
  })

  afterEach(() => {
    fs.rmSync(publicPath, { recursive: true, force: true })
  })

  let agent: DownloadAgentState
  let isAgentOnline: boolean

  beforeEach(() => {
    agent = new DownloadAgentState()
    isAgentOnline = false
  })

  async function createApp() {
    const app = await setupFastify()
    app.decorate('downloadAgent', agent)
    app.decorate('gameServerPoll', {
      isAgentOnline: () => isAgentOnline,
    } as never)
    app.decorate('config', createTestConfig({ uploadPath: publicPath }))
    await app.register(createFilePlugin)
    await registerJwt(app)
    app.register(listDownloadsRoute, { prefix: '/list' })
    return app
  }

  it('should return the downloads with the size of their file', async () => {
    fs.writeFileSync(path.join(publicPath, 'files', 'file.zip'), 'zip-bytes')
    const findAllMock = vi
      .spyOn(DownloadsRepository.prototype, 'findAll')
      .mockResolvedValue([createDownload(1, 'file.zip')])

    const app = await createApp()
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([
      {
        id: 1,
        name: 'Download 1',
        description: 'Description 1',
        filename: 'file.zip',
        imageName: 'image.png',
        filePath: '/files/file.zip',
        imagePath: '/images/image.png',
        fileSize: 'zip-bytes'.length,
        url: null,
        size: 3,
        checksum: 'a'.repeat(64),
        fetchCount: null,
        isAgentFile: false,
        lanUrl: null,
        lanStatus: null,
        categoryId: null,
        categoryName: null,
        categoryPosition: null,
        gameName: null,
        isMustHave: false,
      },
    ])
    expect(findAllMock).toHaveBeenCalledExactlyOnceWith(undefined)
  })

  it('returns the category name', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
      {
        ...createDownload(1, 'file.zip'),
        categoryId: 4,
        categoryName: 'Patch',
        gameName: 'Quake',
        isMustHave: true,
      },
    ])

    const app = await createApp()
    const response = await app.inject({ method: 'GET', url: '/list' })

    const [entry] = response.json<ListDownloadsPayloadSchema>()
    expect(entry).toMatchObject({
      categoryId: 4,
      categoryName: 'Patch',
      gameName: 'Quake',
      isMustHave: true,
    })
  })

  it("returns the category's position", async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
      {
        ...createDownload(1, 'file.zip'),
        categoryId: 4,
        categoryName: 'Patch',
        categoryPosition: 2,
      },
    ])

    const app = await createApp()
    const response = await app.inject({ method: 'GET', url: '/list' })

    const [entry] = response.json<ListDownloadsPayloadSchema>()
    expect(entry).toMatchObject({ categoryId: 4, categoryPosition: 2 })
  })

  it('filters by gameName', async () => {
    const findAllMock = vi
      .spyOn(DownloadsRepository.prototype, 'findAll')
      .mockResolvedValue([])

    const app = await createApp()
    const response = await app.inject({
      method: 'GET',
      url: '/list?gameName=Quake',
    })

    expect(response.statusCode).toBe(200)
    expect(findAllMock).toHaveBeenCalledExactlyOnceWith('Quake')
  })

  it('should return no size for a file that is missing on the disk', async () => {
    fs.writeFileSync(path.join(publicPath, 'files', 'present.zip'), 'zip')
    vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
      createDownload(1, 'missing.zip'),
      createDownload(2, 'present.zip'),
    ])

    const app = await createApp()
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json<{ name: string; fileSize: number | null }[]>()
    expect(payload.map(({ name, fileSize }) => ({ name, fileSize }))).toEqual([
      { name: 'Download 1', fileSize: null },
      { name: 'Download 2', fileSize: 3 },
    ])
  })

  it('should return a link download without a file', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
      {
        ...createDownload(1, 'x'),
        fileId: null,
        filename: null,
        filePath: null,
        url: 'smb://nas/games',
        size: null,
        checksum: null,
      },
    ])

    const app = await createApp()
    const response = await app.inject({ method: 'GET', url: '/list' })

    expect(response.statusCode).toBe(200)
    expect(response.json<ListDownloadsPayloadSchema>()[0]).toMatchObject({
      filename: null,
      filePath: null,
      fileSize: null,
      url: 'smb://nas/games',
      size: null,
      checksum: null,
    })
  })

  it('should return no description for a download without one', async () => {
    fs.writeFileSync(path.join(publicPath, 'files', 'file.zip'), 'zip')
    vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
      { ...createDownload(1, 'file.zip'), description: null },
    ])

    const app = await createApp()
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    expect(
      response.json<ListDownloadsPayloadSchema>()[0].description,
    ).toBeNull()
  })

  describe('the LAN copy', () => {
    // An entry is made for the upload file.zip of createDownload unless it names what it was made for.
    const report = (
      downloads: {
        downloadId: number
        status: 'ready' | 'fetching'
        bytes: number
        name?: string
        source?: string
        checksum?: string | null
      }[],
      looseFiles: { name: string; size: number }[] = [],
      publicUrl = 'http://192.168.0.5:8080/',
    ) => {
      agent.receive({
        roles: ['downloads'],
        publicUrl,
        downloads: downloads.map((download) => ({
          name: 'file.zip',
          source: 'https://lanloft.example/api/files/file.zip',
          checksum: 'a'.repeat(64),
          ...download,
        })),
        looseFiles,
        freeBytes: 1,
      })
    }

    const listOne = async (
      download: Awaited<ReturnType<DownloadsRepository['findAll']>>[number],
    ) => {
      vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
        download,
      ])
      const app = await createApp()
      const response = await app.inject({ method: 'GET', url: '/list' })
      return response.json<ListDownloadsPayloadSchema>()[0]
    }

    it('should return the lanUrl of a ready download while the agent is online', async () => {
      isAgentOnline = true
      report([
        { downloadId: 1, status: 'ready', bytes: 3, name: 'my game.zip' },
      ])

      const entry = await listOne(createDownload(1, 'my game.zip'))

      expect(entry.lanUrl).toBe('http://192.168.0.5:8080/files/1/my%20game.zip')
      expect(entry.lanStatus).toEqual({ status: 'ready', percent: 100 })
    })

    it.each(['javascript:alert(1)', 'data:text/html,x', 'not a url'])(
      'should return no lanUrl for the address %s',
      async (publicUrl) => {
        isAgentOnline = true
        report([{ downloadId: 1, status: 'ready', bytes: 3 }], [], publicUrl)

        const entry = await listOne(createDownload(1, 'file.zip'))

        expect(entry.lanUrl).toBeNull()
      },
    )

    it('should return no lanUrl while the agent is offline', async () => {
      report([{ downloadId: 1, status: 'ready', bytes: 3 }])

      const entry = await listOne(createDownload(1, 'file.zip'))

      expect(entry.lanUrl).toBeNull()
    })

    it('should return the percent of a fetching download', async () => {
      isAgentOnline = true
      report([{ downloadId: 1, status: 'fetching', bytes: 1 }])

      const entry = await listOne({ ...createDownload(1, 'file.zip'), size: 4 })

      expect(entry.lanUrl).toBeNull()
      expect(entry.lanStatus).toEqual({ status: 'fetching', percent: 25 })
    })

    it('should return no percent for a download of unknown size', async () => {
      isAgentOnline = true
      report([{ downloadId: 1, status: 'fetching', bytes: 1 }])

      const entry = await listOne({
        ...createDownload(1, 'file.zip'),
        size: null,
      })

      expect(entry.lanStatus).toEqual({ status: 'fetching', percent: null })
    })

    describe('after an edit', () => {
      const link = (url: string) => ({
        ...createDownload(7, 'x'),
        fileId: null,
        filename: null,
        filePath: null,
        url,
        size: null,
        checksum: null,
      })

      beforeEach(() => {
        isAgentOnline = true
        report([
          {
            downloadId: 7,
            status: 'ready',
            bytes: 3,
            name: 'setup.exe',
            source: 'https://example.com/v1.2/setup.exe',
            checksum: null,
          },
        ])
      })

      it('should link the copy of the link the agent holds', async () => {
        const entry = await listOne(link('https://example.com/v1.2/setup.exe'))

        expect(entry.lanUrl).toBe('http://192.168.0.5:8080/files/7/setup.exe')
      })

      // the name stays setup.exe, so only the source tells the old copy from the new link
      it('should not link the old copy of a link that points elsewhere now', async () => {
        const entry = await listOne(link('https://example.com/v1.3/setup.exe'))

        expect(entry.lanUrl).toBeNull()
        expect(entry.lanStatus).toBeNull()
      })

      it('should not link a copy under the name of before', async () => {
        const entry = await listOne(link('https://example.com/v1.3/setup2.exe'))

        expect(entry.lanUrl).toBeNull()
      })

      it('should not link the copy of a replaced upload', async () => {
        report([{ downloadId: 1, status: 'ready', bytes: 3 }])

        const entry = await listOne({
          ...createDownload(1, 'file.zip'),
          checksum: 'b'.repeat(64),
        })

        expect(entry.lanUrl).toBeNull()
      })
    })

    describe('a downloads role that stopped', () => {
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] })
      })

      afterEach(() => {
        vi.useRealTimers()
      })

      // the poll role of the same agent keeps the heartbeat fresh
      it('should return no lanUrl once no round renewed the report', async () => {
        isAgentOnline = true
        report([{ downloadId: 1, status: 'ready', bytes: 3 }])
        vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)

        const entry = await listOne(createDownload(1, 'file.zip'))

        expect(entry.lanUrl).toBeNull()
        expect(entry.lanStatus).toBeNull()
      })

      it('should return no lanUrl for a loose file once the report aged', async () => {
        isAgentOnline = true
        report([], [{ name: 'extra.iso', size: 99 }])
        vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)

        const entry = await listOne({
          ...createDownload(1, 'x'),
          fileId: null,
          filename: null,
          filePath: null,
          agentFileName: 'extra.iso',
          agentFileSize: 99,
        })

        expect(entry.lanUrl).toBeNull()
      })
    })

    it('should link a loose file of the agent and use its size', async () => {
      isAgentOnline = true
      report([], [{ name: 'extra.iso', size: 99 }])

      const entry = await listOne({
        ...createDownload(1, 'x'),
        fileId: null,
        filename: null,
        filePath: null,
        size: 99,
        checksum: null,
        agentFileName: 'extra.iso',
        agentFileSize: 99,
      })

      expect(entry).toMatchObject({
        isAgentFile: true,
        lanUrl: 'http://192.168.0.5:8080/files/extra.iso',
        lanStatus: null,
        fileSize: 99,
        filePath: null,
        url: null,
      })
    })

    it('should return no lanUrl for a loose file the agent no longer lists', async () => {
      isAgentOnline = true
      report([], [])

      const entry = await listOne({
        ...createDownload(1, 'x'),
        fileId: null,
        filename: null,
        filePath: null,
        agentFileName: 'extra.iso',
        agentFileSize: 99,
      })

      expect(entry.lanUrl).toBeNull()
      expect(entry.isAgentFile).toBe(true)
    })
  })

  describe('the fetch counts', () => {
    const attendeeCookie = (
      app: Awaited<ReturnType<typeof createApp>>,
      hasEditPermission: boolean,
    ) => {
      vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
        username: 'user1',
        status: UserStatus.ACTIVE,
        permissionGroupId: 3,
        isSuper: false,
        mustChangePassword: false,
        passwordChangedAt: null,
      })
      const findRoutePermissionMock = vi
        .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
        .mockResolvedValue(
          hasEditPermission
            ? { id: 1, routeName: 'downloadsEdit', permissionGroupId: 3 }
            : null,
        )
      return {
        findRoutePermissionMock,
        cookies: {
          authorization: app.jwt.sign(
            {
              userId: 5,
              username: 'user1',
              permissionGroupId: 3,
              isSuper: false,
            },
            { expiresIn: '3d' },
          ),
        },
      }
    }

    it('should return the counts to a downloadsEdit holder', async () => {
      vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
        createDownload(1, 'file.zip'),
        { ...createDownload(2, 'other.zip'), fetchCount: 0 },
      ])

      const app = await createApp()
      const { cookies, findRoutePermissionMock } = attendeeCookie(app, true)
      const response = await app.inject({
        method: 'GET',
        url: '/list',
        cookies,
      })

      expect(response.statusCode).toBe(200)
      expect(
        response
          .json<ListDownloadsPayloadSchema>()
          .map(({ fetchCount }) => fetchCount),
      ).toEqual([7, 0])
      expect(findRoutePermissionMock).toHaveBeenCalledWith(3, 'downloadsEdit')
    })

    it('should return null counts to an attendee', async () => {
      vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
        { ...createDownload(1, 'file.zip'), fetchCount: 0 },
        createDownload(2, 'other.zip'),
      ])

      const app = await createApp()
      const { cookies } = attendeeCookie(app, false)
      const response = await app.inject({
        method: 'GET',
        url: '/list',
        cookies,
      })

      expect(response.statusCode).toBe(200)
      expect(
        response
          .json<ListDownloadsPayloadSchema>()
          .map(({ fetchCount }) => fetchCount),
      ).toEqual([null, null])
    })
  })
})
