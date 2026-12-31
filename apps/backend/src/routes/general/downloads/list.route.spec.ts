import { describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../db/repository/Downloads'
import setupFastify from '../../../../tests/setup/setupFastify'
import listDownloadsRoute from './list.route'

describe('GET /general/downloads/list', () => {
  it('should return downloads successfully', async () => {
    const mockDownloads = [
      {
        id: 1,
        name: 'Download 1',
        filename: 'file.zip',
        imageName: 'image.png',
        filePath: '/files/file.zip',
        imagePath: '/files/image.png',
      },
    ]

    const findAllMock = vi
      .spyOn(DownloadsRepository.prototype, 'findAll')
      .mockResolvedValue(mockDownloads as any)

    const app = await setupFastify()
    app.register(listDownloadsRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json()
    expect(payload).toHaveLength(1)
    expect(payload[0].name).toBe('Download 1')
    expect(findAllMock).toHaveBeenCalledTimes(1)
  })
})
