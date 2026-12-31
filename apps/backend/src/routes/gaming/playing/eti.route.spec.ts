import { describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../../tests/setup/setupFastify'
import etiRoute from './eti.route'

describe('GET /eti', () => {
  it('saves eti playing data', async () => {
    const app = await setupFastify()

    const add = vi.fn().mockResolvedValue(undefined)

    app.decorate('playingService', {
      add,
    } as any)

    await app.register(etiRoute)
    await app.ready()

    const response = await app.inject({
      method: 'GET',
      url: '/eti',
      headers: {
        'x-forwarded-for': '127.0.0.2',
      },
      query: {
        player_name: 'PlayerOne',
        current_game: 'game-123',
        macaddr1: 'mac',
        board_manufacturer: 'manufacturer',
        baseboard: 'baseboard',
        system_product_name: 'product',
        bios_release: 'bios',
        cpu: 'cpu',
        windows_edition: 'windows',
      },
    })

    expect(response.statusCode).toBe(200)

    expect(add).toHaveBeenCalledOnce()
    expect(add).toHaveBeenCalledWith({
      hash: expect.any(String),
      ip: '127.0.0.2',
      player: 'PlayerOne',
      etiGameId: 'game-123',
    })

    await app.close()
  })
})
