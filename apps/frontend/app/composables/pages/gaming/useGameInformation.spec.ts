import { beforeEach, describe, expect, it, vi } from 'vitest'
import useSettings from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import { Language } from '~/types'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useGameInformation from './useGameInformation'

vi.mock('~/composables/utils/useApiCall')

type GameInformation = ReturnType<typeof useGameInformation>

describe('useGameInformation', () => {
  beforeEach(() => {
    useSettings().settings.value.config.language = Language.EN
  })

  it('should list the game information of a language', async () => {
    const list = [{ id: 1, name: 'Counter-Strike 2', slug: 'counter-strike-2' }]
    vi.mocked(useApiCall).mockResolvedValue(list)

    expect(await useGameInformation().apiList('de')).toEqual(list)
    expect(useApiCall).toHaveBeenCalledWith(
      '/gaming/game-information?language=de',
      {},
    )
  })

  it('should list no game information when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useGameInformation().apiList('de')).toEqual([])
  })

  it('should load the details of a game', async () => {
    const details = { id: 1, name: 'Counter-Strike 2', content: '# CS2' }
    vi.mocked(useApiCall).mockResolvedValue(details)

    expect(
      await useGameInformation().apiDetail('counter-strike-2', 'de'),
    ).toEqual(details)
    expect(useApiCall).toHaveBeenCalledWith(
      '/gaming/game-information/counter-strike-2?language=de',
      {},
      undefined,
      undefined,
    )
  })

  it('should hand the error handler of the caller on to the request', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const onError = vi.fn()

    await useGameInformation().apiDetail('counter-strike-2', 'de', onError)

    expect(useApiCall).toHaveBeenCalledWith(
      '/gaming/game-information/counter-strike-2?language=de',
      {},
      undefined,
      onError,
    )
  })

  it('should load no details when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(
      await useGameInformation().apiDetail('counter-strike-2', 'de'),
    ).toBeNull()
  })

  it.each([
    [
      'create a game',
      (gameInformation: GameInformation) =>
        gameInformation.apiCreate({ name: 'Quake', language: 'en' }),
      '/gaming/game-information',
      { method: 'post', body: { name: 'Quake', language: 'en' } },
    ],
    [
      'rename a game',
      (gameInformation: GameInformation) =>
        gameInformation.apiUpdate(3, { name: 'Quake Live' }),
      '/gaming/game-information/3',
      { method: 'put', body: { name: 'Quake Live' } },
    ],
    [
      'update the content of a game',
      (gameInformation: GameInformation) =>
        gameInformation.apiUpdateContent(3, { content: '# Quake', version: 2 }),
      '/gaming/game-information/3/content',
      { method: 'put', body: { content: '# Quake', version: 2 } },
    ],
    [
      'delete a game in the language of the settings',
      (gameInformation: GameInformation) => gameInformation.apiDelete('quake'),
      '/gaming/game-information/quake?language=en',
      { method: 'delete' },
    ],
  ])('should %s', async (_, request, url, options) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    expect(await request(useGameInformation())).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(url, options)
  })

  it.each([
    ['isAllowedToCreate', 'gameInformationCreate'],
    ['isAllowedToUpdate', 'gameInformationEdit'],
    ['isAllowedToDelete', 'gameInformationDelete'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const gameInformation = useGameInformation()

    expect(gameInformation[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(gameInformation[permission].value).toBe(true)
  })
})
