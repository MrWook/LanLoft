// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import GameFollowsCard from './GameFollowsCard.vue'

vi.mock('~/composables/utils/useApiCall')

let followed: string[]

describe('GameFollowsCard', () => {
  beforeEach(() => {
    followed = ['Doom', 'Quake']
    vi.mocked(useApiCall)
      .mockReset()
      .mockImplementation(async (url: string, options) => {
        if (options.method === 'delete') {
          followed = followed.filter(
            (name) => `/profile/game-follows/${name}` !== url,
          )
          return true
        }
        return followed
      })
  })

  it('should not render without gameFollow', () => {
    renderComponent(GameFollowsCard)

    expect(screen.queryByTestId('profile-game-follows')).not.toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should list the followed games', async () => {
    grantPermissions('gameFollow')
    renderComponent(GameFollowsCard)

    expect(await screen.findByText('Doom')).toBeVisible()
    expect(screen.getByText('Quake')).toBeVisible()
  })

  it('should unfollow from the profile', async () => {
    grantPermissions('gameFollow')
    renderComponent(GameFollowsCard)
    await screen.findByText('Doom')

    const [firstUnfollow] = screen.getAllByTestId('profile-game-follows-remove')
    await userEvent.click(firstUnfollow)

    expect(useApiCall).toHaveBeenCalledWith(
      '/profile/game-follows/Doom',
      { method: 'delete' },
      'pages.gameFollow',
    )
    await waitFor(() => {
      expect(screen.queryByText('Doom')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Quake')).toBeVisible()
  })

  it('should say that no game is followed', async () => {
    grantPermissions('gameFollow')
    followed = []
    renderComponent(GameFollowsCard)

    expect(
      await screen.findByText('pages.profile.gameFollows.none'),
    ).toBeVisible()
  })

  it('should say when the list could not be loaded', async () => {
    grantPermissions('gameFollow')
    vi.mocked(useApiCall).mockResolvedValue(null)
    renderComponent(GameFollowsCard)

    expect(await screen.findByText('fetch.loadFailed')).toBeVisible()
  })
})
