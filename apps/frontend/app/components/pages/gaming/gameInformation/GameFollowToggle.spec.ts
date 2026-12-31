// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import useGameFollows from '~/composables/useGameFollows'
import GameFollowToggle from './GameFollowToggle.vue'

vi.mock('~/composables/utils/useApiCall')

describe('GameFollowToggle', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  beforeEach(() => {
    vi.mocked(useApiCall)
      .mockReset()
      .mockImplementation(async (url: string) => {
        return url === '/gaming/game-search/games'
          ? [{ name: 'Doom', etiId: 'doom' }]
          : true
      })
    useGameFollows().follows.value = []
  })

  // The toggle shows once the games list has arrived, which its page loads.
  const allowAndLoad = async () => {
    grantPermissions('gameFollow')
    await useGameFollows().loadCatalog()
  }

  it('should hide without gameFollow', () => {
    renderComponent(GameFollowToggle, { props: { etiId: 'doom' } })

    expect(screen.queryByTestId('game-follow-toggle')).not.toBeInTheDocument()
  })

  it('should hide for a guide without a game in the games list', async () => {
    await allowAndLoad()
    renderComponent(GameFollowToggle, { props: { etiId: null } })

    expect(screen.queryByTestId('game-follow-toggle')).not.toBeInTheDocument()
  })

  it('should disable the follow offline', async () => {
    await allowAndLoad()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    renderComponent(GameFollowToggle, { props: { etiId: 'doom' } })

    expect(screen.getByTestId('game-follow-toggle')).toBeDisabled()
  })

  it('should follow and unfollow', async () => {
    await allowAndLoad()
    renderComponent(GameFollowToggle, { props: { etiId: 'doom' } })

    const button = screen.getByTestId('game-follow-toggle')
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(button).toHaveAccessibleName('pages.gameFollow.follow')

    await userEvent.click(button)

    expect(useApiCall).toHaveBeenCalledWith(
      '/profile/game-follows/Doom',
      { method: 'put' },
      'pages.gameFollow',
    )
    await waitFor(() => {
      expect(screen.getByTestId('game-follow-toggle')).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    })
    expect(screen.getByTestId('game-follow-toggle')).toHaveAccessibleName(
      'pages.gameFollow.unfollow',
    )

    await userEvent.click(screen.getByTestId('game-follow-toggle'))

    expect(useApiCall).toHaveBeenLastCalledWith(
      '/profile/game-follows/Doom',
      { method: 'delete' },
      'pages.gameFollow',
    )
    await waitFor(() => {
      expect(screen.getByTestId('game-follow-toggle')).toHaveAttribute(
        'aria-pressed',
        'false',
      )
    })
  })

  it('should show a followed game as followed', async () => {
    await allowAndLoad()
    useGameFollows().follows.value = ['Doom']
    renderComponent(GameFollowToggle, { props: { etiId: 'doom' } })

    expect(screen.getByTestId('game-follow-toggle')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('should stay as it was when the change fails', async () => {
    await allowAndLoad()
    vi.mocked(useApiCall).mockResolvedValue(null)
    renderComponent(GameFollowToggle, { props: { etiId: 'doom' } })

    await userEvent.click(screen.getByTestId('game-follow-toggle'))

    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalled()
    })
    expect(screen.getByTestId('game-follow-toggle')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })
})
