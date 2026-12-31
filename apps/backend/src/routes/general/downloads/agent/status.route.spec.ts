import { afterEach, describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../../db/repository/Downloads'
import DownloadAgentState from '../../../../helper/DownloadAgentState'
import { predefinedGrants } from '../../../../db/seeds/predefinedPermissionGroups'
import setupFastify from '../../../../../tests/setup/setupFastify'
import statusRoute from './status.route'

const download = (id: number) => ({
  id,
  name: `Download ${id}`,
  description: null,
  fileId: null,
  imageId: 1,
  url: 'https://example.com/a.iso',
  size: null,
  checksum: null,
  agentFileName: null,
  agentFileSize: null,
  fetchCount: 0,
  filename: null,
  imageName: 'image.png',
  filePath: null,
  imagePath: '/images/image.png',
})

describe('GET /general/downloads/agent/status', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const setupApp = async (isOnline = true, group = 'content') => {
    vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
      download(1),
      download(2),
      download(3),
      download(4),
    ])
    const agent = new DownloadAgentState()
    agent.receive({
      roles: ['downloads'],
      publicUrl: 'http://192.168.0.5:8080',
      downloads: [
        { downloadId: 1, status: 'ready', bytes: 5 },
        { downloadId: 2, status: 'failed', bytes: 0 },
        { downloadId: 3, status: 'noSpace', bytes: 0 },
      ],
      looseFiles: [{ name: 'extra.zip', size: 5 }],
      freeBytes: 4096,
    })
    const app = await setupFastify()
    app.decorate('downloadAgent', agent)
    app.decorate('gameServerPoll', { isAgentOnline: () => isOnline } as never)
    // Stands in for the authentication hook, which checks the route's name against the group's permissions
    app.addHook('onRequest', async (request, reply) => {
      const { name } = request.routeOptions.config
      const isHeld = predefinedGrants().some(
        (grant) => grant.groupName === group && grant.routeName === name,
      )
      if (!isHeld) {
        return reply.code(403).send({ error: 'accessDenied' })
      }
    })
    app.register(statusRoute, { prefix: '/agent' })
    return app
  }

  it('should return the free space and the refused downloads', async () => {
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/agent/status' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      online: true,
      roles: ['downloads'],
      freeBytes: 4096,
      looseFiles: [{ name: 'extra.zip', size: 5 }],
      refused: [2, 3],
    })
  })

  it('should show an offline agent as empty', async () => {
    const app = await setupApp(false)

    const response = await app.inject({ method: 'GET', url: '/agent/status' })

    expect(response.json()).toEqual({
      online: false,
      roles: [],
      freeBytes: null,
      looseFiles: [],
      refused: [],
    })
  })

  it('should refuse a user without downloadsEdit with 403', async () => {
    const app = await setupApp(true, 'attendee')

    const response = await app.inject({ method: 'GET', url: '/agent/status' })

    expect(response.statusCode).toBe(403)
  })
})
