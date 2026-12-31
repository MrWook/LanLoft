import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useGameServers from './useGameServers'

vi.mock('~/composables/utils/useApiCall')

type GameServers = ReturnType<typeof useGameServers>

const body = {
  gamedigId: 'counterstrike2',
  ip: '192.168.1.10',
  port: '27015',
  customServer: false,
}

describe('useGameServers', () => {
  it('should list the game servers', async () => {
    const servers = [{ id: 1, ...body }]
    vi.mocked(useApiCall).mockResolvedValue(servers)

    expect(await useGameServers().apiList()).toEqual(servers)
    expect(useApiCall).toHaveBeenCalledWith('/gaming/game-server', {})
  })

  it('should load the history of a server for some hours', async () => {
    const history = { events: [], onlineBefore: true }
    vi.mocked(useApiCall).mockResolvedValue(history)

    expect(await useGameServers().apiHistory(4, 24)).toEqual(history)
    expect(useApiCall).toHaveBeenCalledWith('/gaming/game-server/4/history', {
      query: { hours: 24 },
    })
  })

  it('should answer null when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useGameServers().apiList()).toBeNull()
  })

  it.each([
    [
      'create',
      (servers: GameServers) => servers.apiCreate(body),
      '/gaming/game-server',
      { method: 'post', body },
    ],
    [
      'edit',
      (servers: GameServers) => servers.apiEdit(3, body),
      '/gaming/game-server/3',
      { method: 'put', body },
    ],
    [
      'delete',
      (servers: GameServers) => servers.apiDelete(3),
      '/gaming/game-server/3',
      { method: 'delete' },
    ],
  ])('should %s a game server', async (_, request, url, options) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    expect(await request(useGameServers())).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(url, options)
  })

  it.each([
    ['192.168.1.10', true],
    ['0.0.0.0', true],
    ['255.255.255.255', true],
    ['256.1.1.1', false],
    ['192.168.1', false],
    ['192.168.1.10.5', false],
    ['localhost', true],
    ['cs.lan', true],
    ['Game-Server.lan', true],
    ['-cs.lan', false],
    ['cs..lan', false],
    ['cs lan', false],
    ['cs.lan:27015', false],
    ['', false],
  ])('should validate the ip address %o: %s', (ip, isValid) => {
    expect(useGameServers().validateIpAddress(ip)).toBe(isValid)
  })

  it.each([
    [0, false],
    [1, true],
    [27015, true],
    [65535, true],
    [65536, false],
  ])('should validate the port %i: %s', (port, isValid) => {
    expect(useGameServers().validatePort(port)).toBe(isValid)
  })

  describe('getValidationRules', () => {
    const validate = <Value>(
      rules: ((value: Value) => true | string)[],
      value: Value,
    ) => rules.map((rule) => rule(value)).find((result) => result !== true)

    it.each([
      ['', 'form.validation.ipRequired'],
      ['192.168.1', 'form.validation.ipInvalid'],
      ['192.168.1.10', undefined],
    ])('should validate the ip %o with %s', (ip, error) => {
      expect(validate(useGameServers().getValidationRules().ip, ip)).toBe(error)
    })

    it.each([
      // the port is optional
      [0, undefined],
      [27015, undefined],
      [70000, 'form.validation.portRange'],
    ])('should validate the port %i with %s', (port, error) => {
      expect(validate(useGameServers().getValidationRules().port, port)).toBe(
        error,
      )
    })

    it.each([
      [0, 'form.validation.gameRequired'],
      [12, undefined],
    ])('should validate the game %i with %s', (gamedigId, error) => {
      expect(
        validate(useGameServers().getValidationRules().gamedigId, gamedigId),
      ).toBe(error)
    })
  })

  it.each([
    ['isAllowedToAdd', 'gameServerCreate'],
    ['isAllowedToUpdate', 'gameServerEdit'],
    ['isAllowedToDelete', 'gameServerDelete'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const servers = useGameServers()

    expect(servers[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(servers[permission].value).toBe(true)
  })
})
