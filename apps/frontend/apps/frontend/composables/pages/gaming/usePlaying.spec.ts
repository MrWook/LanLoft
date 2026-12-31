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

  it('should delete one machine by its hash', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ hash: 'abc' })

    expect(await usePlaying().apiDeleteMachine('abc')).toEqual({ hash: 'abc' })
    expect(useApiCall).toHaveBeenCalledWith('/gaming/playing/machine/abc', {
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
})
