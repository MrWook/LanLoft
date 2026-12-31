// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { nextTick } from 'vue'
import type { PollEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import translateWithParams from '~~/tests/utils/translateWithParams'
import useUser from '~/composables/useUser'
import PollCard from './PollCard.vue'

const { apiVote } = vi.hoisted(() => ({
  apiVote: vi.fn(),
}))
// The vote request is mocked, the permissions follow the logged in user like in the app
vi.mock('~/composables/pages/general/usePolls', async (importOriginal) => {
  const { default: usePolls } =
    await importOriginal<
      typeof import('~/composables/pages/general/usePolls')
    >()
  return {
    default: () => ({ ...usePolls(), apiVote }),
  }
})

const openPoll: PollEntry = {
  id: 4,
  title: 'Next game?',
  description: 'Starts after the break\nBring headphones',
  expires: '2019-11-22T15:00:00.000Z',
  createdAt: '2019-11-22T13:00:00.000Z',
  multiSelect: false,
  items: [
    { id: 1, name: 'CS2', votes: null },
    { id: 2, name: 'Quake', votes: null },
  ],
  voters: 2,
  ownVotes: [],
}

const votedPoll: PollEntry = {
  ...openPoll,
  items: [
    { id: 1, name: 'CS2', votes: 2 },
    { id: 2, name: 'Quake', votes: 1 },
  ],
  voters: 3,
  ownVotes: [2],
}

interface RenderOptions {
  poll?: PollEntry
  isOpen?: boolean
  now?: number
}

const renderCard = ({
  poll = openPoll,
  isOpen = true,
  now,
}: RenderOptions = {}) => {
  return renderComponent(PollCard, {
    props: { poll, isOpen, now },
    global: {
      mocks: {
        // with the arguments, e.g. the count of a plural
        $t: (key: string, argument?: unknown) =>
          argument === undefined ? key : `${key} ${JSON.stringify(argument)}`,
      },
    },
  })
}

const options = () => screen.queryAllByTestId('poll-option')
const voteButton = () => screen.getByTestId('poll-vote')

describe('PollCard', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should show the title, the description and when it ends', () => {
    renderCard()

    expect(screen.getByText('Next game?')).toBeInTheDocument()
    expect(screen.getByTestId('poll-description').textContent).toBe(
      'Starts after the break\nBring headphones',
    )
    expect(screen.getByTestId('poll-expires')).toHaveTextContent(
      'pages.poll.endsAt dateDayTime 2019-11-22T15:00:00.000Z',
    )
    expect(screen.getByTestId('poll-voters')).toHaveTextContent(
      'pages.poll.voters 2',
    )
  })

  it('should say when a closed poll ended', () => {
    renderCard({ poll: votedPoll, isOpen: false })

    expect(screen.getByTestId('poll-expires')).toHaveTextContent(
      'pages.poll.endedAt dateDayTime 2019-11-22T15:00:00.000Z',
    )
  })

  it('should count down to the end of an open poll', () => {
    vi.mocked(useI18n().t).mockImplementation(
      (key: string | number, params?: Record<string, unknown>) =>
        translateWithParams(String(key), params),
    )
    renderCard({ now: Date.parse('2019-11-22T13:35:00.000Z') })

    expect(screen.getByTestId('poll-expires')).toHaveTextContent(
      'pages.poll.closesIn {"time":"timeLeft.hoursMinutes {\\"hours\\":1,\\"minutes\\":25}"}',
    )
  })

  // "72:15 h" read as a clock time, and the end's date stands right before it.
  it('should count down nothing while the end is a day or more away', () => {
    renderCard({ now: Date.parse('2019-11-19T14:45:00.000Z') })

    expect(screen.getByTestId('poll-expires')).toHaveTextContent(
      'pages.poll.endsAt dateDayTime 2019-11-22T15:00:00.000Z',
    )
    expect(screen.getByTestId('poll-expires')).not.toHaveTextContent(
      'pages.poll.closesIn',
    )
  })

  it('should count down nothing on a closed poll', () => {
    renderCard({
      poll: votedPoll,
      isOpen: false,
      now: Date.parse('2019-11-22T16:00:00.000Z'),
    })

    expect(screen.getByTestId('poll-expires')).not.toHaveTextContent(
      'pages.poll.closesIn',
    )
  })

  it('should leave out an empty description', () => {
    renderCard({ poll: { ...openPoll, description: '' } })

    expect(screen.queryByTestId('poll-description')).not.toBeInTheDocument()
  })

  it('should mark a multiple choice poll', () => {
    renderCard({ poll: { ...openPoll, multiSelect: true } })

    expect(screen.getByTestId('poll-multi-select')).toHaveTextContent(
      'pages.poll.multiSelect',
    )
  })

  describe('voting', () => {
    it('should offer one choice of a single choice poll and vote for it', async () => {
      grantPermissions('pollVote')
      apiVote.mockResolvedValue(true)
      const view = renderCard()

      expect(screen.getAllByRole('radio')).toHaveLength(2)
      expect(voteButton()).toBeDisabled()
      expect(screen.getByTestId('poll-results-after-vote')).toBeInTheDocument()

      await userEvent.click(screen.getByLabelText('Quake'))
      await userEvent.click(screen.getByLabelText('CS2'))
      await userEvent.click(voteButton())

      expect(apiVote).toHaveBeenCalledOnce()
      expect(apiVote).toHaveBeenCalledWith(4, { itemIds: [1] })
      expect(view.emitted('voted')).toEqual([[openPoll]])
    })

    it('should disable the vote offline', async () => {
      grantPermissions('pollVote')
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
      renderCard()

      await userEvent.click(screen.getByLabelText('Quake'))

      expect(voteButton()).toBeDisabled()
    })

    it('should take no second vote before the page refreshed', async () => {
      grantPermissions('pollVote')
      apiVote.mockResolvedValue(true)
      renderCard()

      await userEvent.click(screen.getByLabelText('CS2'))
      await userEvent.click(voteButton())

      expect(screen.queryByRole('radio')).not.toBeInTheDocument()
      expect(screen.queryByTestId('poll-vote')).not.toBeInTheDocument()
      expect(screen.getByTestId('poll-voted')).toBeInTheDocument()
    })

    it('should offer the choices again to the next user on the same machine', async () => {
      grantPermissions('pollVote')
      apiVote.mockResolvedValue(true)
      const { user } = useUser()
      user.value.userId = 1
      renderCard()

      await userEvent.click(screen.getByLabelText('CS2'))
      await userEvent.click(voteButton())
      expect(screen.getByTestId('poll-voted')).toBeInTheDocument()

      // a logout and the next login keep the page, so the card sees only the user change
      user.value.userId = 2
      await nextTick()

      expect(screen.queryByTestId('poll-voted')).not.toBeInTheDocument()
      expect(screen.getAllByRole('radio')).toHaveLength(2)
      expect(screen.getByLabelText('CS2')).not.toBeChecked()
      expect(voteButton()).toBeDisabled()
    })

    it('should offer several choices of a multiple choice poll', async () => {
      grantPermissions('pollVote')
      apiVote.mockResolvedValue(true)
      const poll = {
        ...openPoll,
        multiSelect: true,
        items: [...openPoll.items, { id: 3, name: 'Worms', votes: null }],
      }
      renderCard({ poll })

      expect(screen.getAllByRole('checkbox')).toHaveLength(3)

      await userEvent.click(screen.getByLabelText('CS2'))
      await userEvent.click(screen.getByLabelText('Worms'))
      await userEvent.click(voteButton())

      expect(apiVote).toHaveBeenCalledWith(4, { itemIds: [1, 3] })
    })

    it('should keep the choice when the vote failed', async () => {
      grantPermissions('pollVote')
      apiVote.mockResolvedValue(null)
      const view = renderCard()

      await userEvent.click(screen.getByLabelText('Quake'))
      await userEvent.click(voteButton())

      expect(view.emitted('voted')).toBeUndefined()
      expect(screen.getByLabelText('Quake')).toBeChecked()
      expect(voteButton()).toBeEnabled()
    })

    it('should ask a logged out visitor to log in', () => {
      renderCard()

      expect(options()).toHaveLength(0)
      expect(screen.queryByTestId('poll-vote')).not.toBeInTheDocument()
      expect(screen.getByTestId('poll-vote-hint')).toHaveTextContent(
        'pages.poll.loginToVote',
      )
    })

    it('should tell a logged in user without the permission', () => {
      useUser().user.value.isLoggedIn = true

      renderCard()

      expect(options()).toHaveLength(0)
      expect(screen.getByTestId('poll-vote-hint')).toHaveTextContent(
        'pages.poll.noVotePermission',
      )
    })

    it('should show the results instead of the choices once voted', () => {
      grantPermissions('pollVote')

      renderCard({ poll: votedPoll })

      expect(options()).toHaveLength(0)
      expect(screen.queryByTestId('poll-vote')).not.toBeInTheDocument()
      expect(screen.queryByTestId('poll-vote-hint')).not.toBeInTheDocument()
      expect(screen.getByTestId('poll-voted')).toHaveTextContent(
        'pages.poll.voted',
      )
      expect(screen.getByTestId('poll-results')).toBeInTheDocument()
      expect(screen.getByTestId('poll-result-own-vote')).toBeInTheDocument()
    })

    it('should show the results of a closed poll without offering a vote', () => {
      grantPermissions('pollVote')

      renderCard({ poll: { ...votedPoll, ownVotes: [] }, isOpen: false })

      expect(options()).toHaveLength(0)
      expect(screen.queryByTestId('poll-vote-hint')).not.toBeInTheDocument()
      expect(screen.queryByTestId('poll-voted')).not.toBeInTheDocument()
      expect(screen.getByTestId('poll-results')).toBeInTheDocument()
    })

    it('should not show results the server did not send', () => {
      grantPermissions('pollVote')

      renderCard()

      expect(screen.queryByTestId('poll-results')).not.toBeInTheDocument()
    })
  })

  describe('managing', () => {
    it('should show no admin buttons without permissions', () => {
      renderCard()

      expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
      expect(screen.queryByTestId('button-close-poll')).not.toBeInTheDocument()
      expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
    })

    it.each([
      ['edit', 'pollEdit', 'button-edit'],
      ['close', 'pollClose', 'button-close-poll'],
      ['delete', 'pollDelete', 'button-delete'],
    ] as const)(
      'should emit %s with the permission %s',
      async (event, routeName, testId) => {
        grantPermissions(routeName)
        const view = renderCard()

        await userEvent.click(screen.getByTestId(testId))

        expect(view.emitted(event)).toEqual([[openPoll]])
      },
    )

    it('should not offer to close a poll that is closed already', () => {
      grantPermissions('pollClose', 'pollEdit', 'pollDelete')

      renderCard({ poll: votedPoll, isOpen: false })

      const header = screen.getByTestId('widget-header')
      expect(within(header).queryByTestId('button-close-poll')).toBeNull()
      expect(within(header).getByTestId('button-edit')).toBeInTheDocument()
      expect(within(header).getByTestId('button-delete')).toBeInTheDocument()
    })

    it('should name the close button', () => {
      grantPermissions('pollClose')

      renderCard()

      expect(
        screen.getByRole('button', { name: 'pages.poll.close' }),
      ).toBeInTheDocument()
    })
  })
})
