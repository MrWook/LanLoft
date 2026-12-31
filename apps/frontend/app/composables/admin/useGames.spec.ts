import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useGames from './useGames'

vi.mock('~/composables/utils/useApiCall')

type Games = ReturnType<typeof useGames>

const gamedigOnly = { name: 'CS2', gamedigId: 'counterstrike2', etiId: null }
const etiOnly = { name: 'Counter-Strike 2', gamedigId: null, etiId: '730' }
const both = { name: 'Quake', gamedigId: 'quake3', etiId: '2200' }
const etiWithEmptyGamedig = { name: 'Doom', gamedigId: '', etiId: '2280' }

describe('useGames', () => {
  it('should list the games', async () => {
    vi.mocked(useApiCall).mockResolvedValue([gamedigOnly, etiOnly])

    expect(await useGames().apiList()).toEqual([gamedigOnly, etiOnly])
    expect(useApiCall).toHaveBeenCalledWith('/admin/games', {})
  })

  it('should answer null when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useGames().apiList()).toBeNull()
  })

  it.each([
    [
      'update the game data',
      (games: Games) => games.apiUpdateData(),
      '/admin/games/update-data',
      { method: 'post' },
    ],
    [
      'merge two games',
      (games: Games) =>
        games.apiMerge({ targetName: 'CS2', sourceName: 'Counter-Strike 2' }),
      '/admin/games/merge',
      {
        method: 'post',
        body: { targetName: 'CS2', sourceName: 'Counter-Strike 2' },
      },
    ],
  ])('should %s', async (_, request, url, options) => {
    vi.mocked(useApiCall).mockResolvedValue({ success: true, message: '' })

    expect(await request(useGames())).toEqual({ success: true, message: '' })
    expect(useApiCall).toHaveBeenCalledWith(url, options)
  })

  it.each([
    ['a gamedig game with an eti game', gamedigOnly, etiOnly, true],
    ['an eti game with a gamedig game', etiOnly, gamedigOnly, true],
    ['two gamedig games', gamedigOnly, gamedigOnly, false],
    ['two eti games', etiOnly, etiOnly, false],
    ['a game known to both with an eti game', both, etiOnly, false],
    ['a gamedig game with a game known to both', gamedigOnly, both, false],
    [
      'an eti game with an empty gamedig id with a gamedig game',
      etiWithEmptyGamedig,
      gamedigOnly,
      true,
    ],
    [
      'a gamedig game with an eti game with an empty gamedig id',
      gamedigOnly,
      etiWithEmptyGamedig,
      true,
    ],
  ])('should tell if %s can be merged', (_, game1, game2, canMerge) => {
    expect(useGames().canMergeGames(game1, game2)).toBe(canMerge)
  })

  it.each([
    ['isAllowedToList', 'gamesList'],
    ['isAllowedToUpdateData', 'gamesUpdateData'],
    ['isAllowedToMerge', 'gamesMerge'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const games = useGames()

    expect(games[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(games[permission].value).toBe(true)
  })
})
