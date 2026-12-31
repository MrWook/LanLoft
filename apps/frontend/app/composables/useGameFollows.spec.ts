import { beforeEach, describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useGameFollows from './useGameFollows'

vi.mock('~/composables/utils/useApiCall')

describe('useGameFollows', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('should not load without the permission', async () => {
    const $follows = useGameFollows()
    await $follows.load()

    expect(useApiCall).not.toHaveBeenCalled()
    expect($follows.isAllowed.value).toBe(false)
  })

  it('should load the followed games', async () => {
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockResolvedValue(['Doom', 'Quake'])

    const $follows = useGameFollows()
    await $follows.load()

    expect(useApiCall).toHaveBeenCalledWith('/profile/game-follows', {})
    expect($follows.follows.value).toEqual(['Doom', 'Quake'])
    expect($follows.isFollowing('Doom')).toBe(true)
    expect($follows.isFollowing('Unreal')).toBe(false)
  })

  it('should name the game of a guide by its ETI ID', async () => {
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockResolvedValue([
      { name: 'Counter-Strike 2', etiId: 'cs2' },
      { name: 'Minecraft', etiId: null },
    ])

    const $follows = useGameFollows()
    await $follows.loadCatalog()

    expect(useApiCall).toHaveBeenCalledWith('/gaming/game-search/games', {})
    expect($follows.gameNameOf('cs2')).toBe('Counter-Strike 2')
    expect($follows.gameNameOf('unknown')).toBeNull()
    expect($follows.gameNameOf(null)).toBeNull()
  })

  it('should not load the games list without the permission', async () => {
    await useGameFollows().loadCatalog()

    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should keep the followed games when a reload fails', async () => {
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockResolvedValueOnce(['Doom'])
    const $follows = useGameFollows()
    await $follows.load()

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    await $follows.load()

    expect($follows.follows.value).toEqual(['Doom'])
    expect($follows.isLoadFailed.value).toBe(true)
  })

  it('should follow and unfollow', async () => {
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockResolvedValue(true)
    const $follows = useGameFollows()

    await $follows.toggle('Counter-Strike: 2')
    expect(useApiCall).toHaveBeenLastCalledWith(
      '/profile/game-follows/Counter-Strike%3A%202',
      { method: 'put' },
      'pages.gameFollow',
    )
    expect($follows.follows.value).toEqual(['Counter-Strike: 2'])

    await $follows.toggle('Counter-Strike: 2')
    expect(useApiCall).toHaveBeenLastCalledWith(
      '/profile/game-follows/Counter-Strike%3A%202',
      { method: 'delete' },
      'pages.gameFollow',
    )
    expect($follows.follows.value).toEqual([])
  })

  it('should keep the old state when the toggle fails', async () => {
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockResolvedValueOnce(['Doom'])
    const $follows = useGameFollows()
    await $follows.load()

    vi.mocked(useApiCall).mockResolvedValue(null)
    await $follows.toggle('Doom')
    await $follows.toggle('Quake')

    expect($follows.follows.value).toEqual(['Doom'])
  })

  it('should send a second toggle of the same game only once while it runs', async () => {
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockResolvedValue(true)
    const $follows = useGameFollows()

    await Promise.all([$follows.toggle('Doom'), $follows.toggle('Doom')])

    expect(useApiCall).toHaveBeenCalledTimes(1)
    expect($follows.follows.value).toEqual(['Doom'])
  })
})
