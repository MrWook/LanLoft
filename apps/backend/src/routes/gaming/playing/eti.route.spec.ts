import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import type PlayingService from '../../../services/Playing'
import setupFastify from '../../../../tests/setup/setupFastify'
import trustProxy from '../../../helper/trustProxy'
import etiRoute from './eti.route'

const hardware = {
  macaddr1: 'mac',
  board_manufacturer: 'manufacturer',
  baseboard: 'baseboard',
  system_product_name: 'product',
  bios_release: 'bios',
  cpu: 'cpu',
  windows_edition: 'windows',
}

const setupApp = async (trustedProxy?: string, { isStored = true } = {}) => {
  const app = await setupFastify({ trustProxy: trustProxy(trustedProxy) })

  const add = vi.fn<PlayingService['report']>().mockResolvedValue(isStored)

  app.decorate('playingService', { report: add } as unknown as PlayingService)

  await app.register(etiRoute)
  await app.ready()

  return { app, add }
}

describe('GET /eti', () => {
  it('saves eti playing data', async () => {
    const { app, add } = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/eti',
      remoteAddress: '127.0.0.2',
      query: {
        player_name: 'PlayerOne',
        current_game: 'game-123',
        ...hardware,
      },
    })

    expect(response.statusCode).toBe(200)

    expect(add).toHaveBeenCalledOnce()
    expect(add).toHaveBeenCalledWith({
      hash: expect.any(String) as string,
      ip: '127.0.0.2',
      name: 'PlayerOne',
      etiGameId: 'game-123',
      hardware: expect.any(Object) as object,
    })

    await app.close()
  })

  it('should pass the hardware fields and hostname to the service', async () => {
    const { app, add } = await setupApp()

    await app.inject({
      method: 'GET',
      url: '/eti',
      query: { player_name: 'PlayerOne', hostname: 'pc-one', ...hardware },
    })

    expect(add.mock.calls[0][0].hardware).toEqual({
      hostname: 'pc-one',
      macAddress: 'mac',
      cpu: 'cpu',
      mainboard: 'manufacturer baseboard',
      osEdition: 'windows',
      systemProductName: 'product',
      biosRelease: 'bios',
    })

    await app.close()
  })

  it('should cut a mainboard longer than its column', async () => {
    const { app, add } = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/eti',
      query: {
        player_name: 'PlayerOne',
        ...hardware,
        board_manufacturer: 'm'.repeat(191),
        baseboard: 'b'.repeat(191),
      },
    })

    expect(response.statusCode).toBe(200)
    expect(add.mock.calls[0][0].hardware.mainboard).toBe('m'.repeat(191))

    await app.close()
  })

  it('keeps the address of the connection rather than the one the client claims', async () => {
    const { app, add } = await setupApp()

    await app.inject({
      method: 'GET',
      url: '/eti',
      remoteAddress: '10.0.0.5',
      headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' },
      query: { player_name: 'PlayerOne', ...hardware },
    })

    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ ip: '10.0.0.5' }),
    )

    await app.close()
  })

  it('takes the address the trusted proxy names', async () => {
    const { app, add } = await setupApp('172.31.250.10')

    await app.inject({
      method: 'GET',
      url: '/eti',
      remoteAddress: '172.31.250.10',
      headers: { 'x-forwarded-for': '192.168.1.42' },
      query: { player_name: 'PlayerOne', ...hardware },
    })

    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ ip: '192.168.1.42' }),
    )

    await app.close()
  })

  it('ignores the address another connection names next to a trusted proxy', async () => {
    const { app, add } = await setupApp('172.31.250.10')

    await app.inject({
      method: 'GET',
      url: '/eti',
      remoteAddress: '10.0.0.5',
      headers: { 'x-forwarded-for': '192.168.1.42' },
      query: { player_name: 'PlayerOne', ...hardware },
    })

    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ ip: '10.0.0.5' }),
    )

    await app.close()
  })

  it.each(['player_name', 'current_game', 'cpu'])(
    'rejects a %s longer than its column',
    async (field) => {
      const { app, add } = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/eti',
        query: {
          player_name: 'PlayerOne',
          ...hardware,
          [field]: 'a'.repeat(192),
        },
      })

      expect(response.statusCode).toBe(400)
      expect(add).not.toHaveBeenCalled()

      await app.close()
    },
  )

  it('uses the request ip and an empty game when not provided', async () => {
    const { app, add } = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/eti',
      remoteAddress: '10.0.0.5',
      query: { player_name: 'PlayerOne', ...hardware },
    })

    expect(response.statusCode).toBe(200)
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ ip: '10.0.0.5', etiGameId: '' }),
    )

    await app.close()
  })

  it('identifies a machine by its hardware only', async () => {
    const { app, add } = await setupApp()
    const report = (query: Record<string, string>) =>
      app.inject({ method: 'GET', url: '/eti', query })

    await report({ player_name: 'PlayerOne', current_game: 'a', ...hardware })
    await report({ player_name: 'Renamed', current_game: 'b', ...hardware })
    await report({ player_name: 'PlayerOne', ...hardware, cpu: 'other-cpu' })

    const [first, renamed, otherMachine] = add.mock.calls.map(
      ([entry]) => entry.hash,
    )
    expect(renamed).toBe(first)
    expect(otherMachine).not.toBe(first)

    await app.close()
  })

  it('identifies a machine independent of the query parameter order', async () => {
    const { app, add } = await setupApp()
    const report = (query: Record<string, string>) =>
      app.inject({ method: 'GET', url: '/eti', query })
    const reversedHardware = Object.fromEntries(
      Object.entries(hardware).reverse(),
    )

    await report({ ...hardware, player_name: 'PlayerOne' })
    await report({ player_name: 'PlayerOne', ...reversedHardware })

    const [first, reversed] = add.mock.calls.map(([entry]) => entry.hash)
    expect(reversed).toBe(first)

    await app.close()
  })

  it('keeps the hash of the hardware fields in their documented order', async () => {
    const { app, add } = await setupApp()

    await app.inject({
      method: 'GET',
      url: '/eti',
      query: { player_name: 'PlayerOne', ...hardware },
    })

    // hashes stored before the order was fixed must stay valid
    expect(add.mock.calls[0][0].hash).toBe(
      createHash('sha1')
        .update('mac-manufacturer-baseboard-product-bios-cpu-windows')
        .digest('hex'),
    )

    await app.close()
  })

  it('answers 200 to a new machine the full list refused, as ETI ignores the answer', async () => {
    const { app, add } = await setupApp(undefined, { isStored: false })

    const response = await app.inject({
      method: 'GET',
      url: '/eti',
      query: { player_name: 'PlayerOne', ...hardware },
    })

    expect(response.statusCode).toBe(200)
    expect(add).toHaveBeenCalledOnce()

    await app.close()
  })

  it('rejects a report without hardware information', async () => {
    const { app, add } = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/eti',
      query: { player_name: 'PlayerOne', current_game: 'game-123' },
    })

    expect(response.statusCode).toBe(400)
    expect(add).not.toHaveBeenCalled()

    await app.close()
  })
})
