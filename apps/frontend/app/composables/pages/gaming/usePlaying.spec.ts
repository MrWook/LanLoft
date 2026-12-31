import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import usePlaying from './usePlaying'

vi.mock('~/composables/utils/useApiCall')

describe('usePlaying', () => {
  it('should list the played games', async () => {
    const games = [{ etiGameId: 'cs2', amount: 4 }]
    vi.mocked(useApiCall).mockResolvedValue(games)

    expect(await usePlaying().apiList()).toEqual(games)
    expect(useApiCall).toHaveBeenCalledWith('/gaming/playing/games', {})
  })

  it('should delete the players of a game', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    expect(await usePlaying().apiDelete('cs2')).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith('/gaming/playing/cs2', {
      method: 'delete',
    })
  })

  it('should delete one machine by its id', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 7 })

    expect(await usePlaying().apiDeleteMachine(7)).toEqual({ id: 7 })
    expect(useApiCall).toHaveBeenCalledWith('/gaming/playing/player/7', {
      method: 'delete',
    })
  })

  it('should grant isAllowedToDeleteMachine with deletePlayingMachine', () => {
    const { isAllowedToDelete, isAllowedToDeleteMachine } = usePlaying()

    expect(isAllowedToDeleteMachine.value).toBe(false)

    grantPermissions('deletePlayingMachine')

    expect(isAllowedToDeleteMachine.value).toBe(true)
    expect(isAllowedToDelete.value).toBe(false)
  })

  it('should grant isAllowedToDelete with deletePlaying', () => {
    const { isAllowedToDelete } = usePlaying()

    expect(isAllowedToDelete.value).toBe(false)

    grantPermissions('deletePlaying')

    expect(isAllowedToDelete.value).toBe(true)
  })

  it('should claim a player', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    expect(await usePlaying().apiClaim(7)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith('/gaming/playing/player/7/claim', {
      method: 'post',
    })
  })

  it('should unclaim a player', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    expect(await usePlaying().apiUnclaim(7)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith('/gaming/playing/player/7/claim', {
      method: 'delete',
    })
  })

  it.each([[5], [null]])(
    'should set the link of a player to %s',
    async (userId) => {
      vi.mocked(useApiCall).mockResolvedValue(true)

      expect(await usePlaying().apiSetLink(7, userId)).toBe(true)
      expect(useApiCall).toHaveBeenCalledWith('/gaming/playing/player/7/link', {
        method: 'put',
        body: { userId },
      })
    },
  )

  it('should list the link candidates', async () => {
    const candidates = [{ id: 5, name: 'Alice' }]
    vi.mocked(useApiCall).mockResolvedValue(candidates)

    expect(await usePlaying().apiLinkCandidates()).toEqual(candidates)
    expect(useApiCall).toHaveBeenCalledWith(
      '/gaming/playing/link-candidates',
      {},
    )
  })

  it('should grant isAllowedToClaim with playingClaim', () => {
    const { isAllowedToClaim, isAllowedToEditLink } = usePlaying()

    expect(isAllowedToClaim.value).toBe(false)

    grantPermissions('playingClaim')

    expect(isAllowedToClaim.value).toBe(true)
    expect(isAllowedToEditLink.value).toBe(false)
  })

  it('should grant isAllowedToEditLink with playingLinkEdit', () => {
    const { isAllowedToClaim, isAllowedToEditLink } = usePlaying()

    expect(isAllowedToEditLink.value).toBe(false)

    grantPermissions('playingLinkEdit')

    expect(isAllowedToEditLink.value).toBe(true)
    expect(isAllowedToClaim.value).toBe(false)
  })
})
