// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file -- test stubs */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, type PropType } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type {
  ListPollsPayloadSchema,
  PollEntry,
} from '@repo/shared/src/api/general/poll/listPolls.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import {
  publishLiveUpdate,
  setLiveUpdatesConnected,
} from '~~/tests/utils/liveUpdates'
import usePolls from '~/composables/pages/general/usePolls'
import useUser from '~/composables/useUser'
import pollInterval from '~/utils/pollInterval'
import Poll from './poll.vue'

vi.mock('~/composables/pages/general/usePolls', () => ({
  default: vi.fn(),
}))

const now = new Date('2019-11-22T14:00:00.000Z')

const createPoll = (
  id: number,
  expires: string,
  votes: number | null,
): PollEntry => ({
  id,
  title: `Poll ${id}`,
  description: '',
  expires,
  createdAt: '2019-11-22T10:00:00.000Z',
  multiSelect: false,
  items: [
    { id: id * 10 + 1, name: 'Yes', votes },
    { id: id * 10 + 2, name: 'No', votes },
  ],
  voters: votes ?? 0,
  ownVotes: [],
})

const polls = [
  createPoll(1, '2019-11-22T16:00:00.000Z', null),
  createPoll(2, '2019-11-22T12:00:00.000Z', 3),
  createPoll(3, '2019-11-22T14:30:00.000Z', null),
  createPoll(4, '2019-11-22T13:00:00.000Z', 1),
]

const payload = (
  shownPolls: PollEntry[] = polls,
  serverTime = now.toISOString(),
): ListPollsPayloadSchema => ({ serverTime, polls: shownPolls })

// Shows the poll the page hands to the card and lets a test emit its events
const PollCard = defineComponent({
  props: {
    poll: { type: Object as PropType<PollEntry>, required: true },
    isOpen: { type: Boolean, required: true },
  },
  emits: ['voted', 'edit', 'close', 'delete'],
  setup: (props, { emit }) => {
    const button = (event: 'voted' | 'edit' | 'close' | 'delete') =>
      h(
        'button',
        {
          onClick: () => {
            emit(event, props.poll)
          },
        },
        `${event} ${props.poll.title}`,
      )
    return () =>
      h(
        'div',
        {
          'data-testid': 'poll-card-stub',
          'data-open': String(props.isOpen),
        },
        [
          h('span', props.poll.title),
          button('voted'),
          button('edit'),
          button('close'),
          button('delete'),
        ],
      )
  },
})

// Shows the poll the page hands to the dialog and lets a test emit its events
const DialogPoll = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: { type: Object, default: undefined },
  },
  emits: ['save', 'edit'],
  setup: (props, { emit }) => {
    const save = () => {
      emit('save', { id: 9 })
    }
    const edit = () => {
      emit('edit', { id: props.data?.id })
    }
    return () =>
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-poll' }, [
            h(
              'span',
              { 'data-testid': 'dialog-data' },
              props.data?.title ?? 'new poll',
            ),
            h('button', { onClick: save }, 'dialog save'),
            h('button', { onClick: edit }, 'dialog edit'),
          ])
        : null
  },
})

interface Permissions {
  isAllowedToAdd?: boolean
  isAllowedToUpdate?: boolean
}

const mockPolls = (permissions: Permissions = {}) => {
  const $polls = {
    apiList: vi.fn().mockResolvedValue(payload()),
    apiCreate: vi.fn(),
    apiUpdate: vi.fn(),
    apiDelete: vi.fn().mockResolvedValue(true),
    apiClose: vi.fn().mockResolvedValue(true),
    apiVote: vi.fn(),
    isAllowedToAdd: computed(() => permissions.isAllowedToAdd ?? false),
    isAllowedToUpdate: computed(() => permissions.isAllowedToUpdate ?? false),
    isAllowedToDelete: computed(() => true),
    isAllowedToClose: computed(() => true),
    isAllowedToVote: computed(() => true),
  }
  vi.mocked(usePolls).mockReturnValue($polls)
  return $polls
}

const renderPage = () =>
  renderAsyncComponent(Poll, {
    global: {
      mocks: {
        // with the parameters, so the specs see what the page puts into the texts
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
      stubs: { PollCard, DialogPoll },
    },
  })

const titlesIn = (testId: string) => {
  const section = screen.queryByTestId(testId)
  if (!section) {
    return []
  }
  return within(section)
    .queryAllByTestId('poll-card-stub')
    .map((card) => card.querySelector('span')!.textContent)
}

const fakeClock = () => {
  vi.useFakeTimers({
    now,
    toFake: [
      'Date',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
    ],
  })
}

describe('poll page', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should set the page title', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    mockPolls()

    await renderPage()

    expect(useHead).toHaveBeenCalledWith({ title: 'menu.party.poll' })
  })

  it('should show the open polls ending first first, then the closed ones ended last first', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    mockPolls()

    await renderPage()

    expect(titlesIn('poll-section-open')).toEqual(['Poll 3', 'Poll 1'])
    expect(titlesIn('poll-section-closed')).toEqual(['Poll 4', 'Poll 2'])
    expect(
      within(screen.getByTestId('poll-section-open'))
        .getAllByTestId('poll-card-stub')
        .map((card) => card.dataset.open),
    ).toEqual(['true', 'true'])
    expect(
      within(screen.getByTestId('poll-section-closed'))
        .getAllByTestId('poll-card-stub')
        .map((card) => card.dataset.open),
    ).toEqual(['false', 'false'])
    expect(screen.queryByTestId('poll-empty')).not.toBeInTheDocument()
  })

  it('should leave out a section without polls', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const $polls = mockPolls()
    $polls.apiList.mockResolvedValue(payload([polls[0]]))

    await renderPage()

    expect(screen.getByTestId('poll-section-open')).toBeInTheDocument()
    expect(screen.queryByTestId('poll-section-closed')).not.toBeInTheDocument()
  })

  it('should show a hint without polls', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const $polls = mockPolls()
    $polls.apiList.mockResolvedValue(payload([]))

    await renderPage()

    expect(screen.getByTestId('poll-empty')).toHaveTextContent(
      'pages.poll.noPolls',
    )
    expect(screen.queryByTestId('poll-section-open')).not.toBeInTheDocument()
    expect(screen.queryByTestId('poll-section-closed')).not.toBeInTheDocument()
  })

  it('should say so instead of the hint when the polls could not be loaded', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const $polls = mockPolls()
    $polls.apiList.mockResolvedValue(null)

    await renderPage()

    expect(screen.getByTestId('load-failed')).toHaveTextContent(
      'fetch.loadFailed',
    )
    expect(screen.queryByTestId('poll-empty')).not.toBeInTheDocument()
  })

  it('should load the polls again on a retry', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const $polls = mockPolls()
    $polls.apiList.mockResolvedValue(null)
    await renderPage()
    $polls.apiList.mockResolvedValue(payload())

    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect($polls.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('poll-section-open')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  it('should tell open from closed by the clock of the server', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const $polls = mockPolls()
    // the server is 40 minutes ahead, Poll 3 ended there at 14:30
    $polls.apiList.mockResolvedValue(payload(polls, '2019-11-22T14:40:00.000Z'))

    await renderPage()

    expect(titlesIn('poll-section-open')).toEqual(['Poll 1'])
    expect(titlesIn('poll-section-closed')).toEqual([
      'Poll 3',
      'Poll 4',
      'Poll 2',
    ])
  })

  it('should move a poll the server closed before the clock of the page ticks again', async () => {
    fakeClock()
    setLiveUpdatesConnected(true)
    const $polls = mockPolls()
    await renderPage()
    // closed early, it ends at the time of the server that sent the list
    const closedPoll1 = createPoll(1, '2019-11-22T14:00:03.000Z', 0)
    $polls.apiList.mockResolvedValue(
      payload(
        [closedPoll1, polls[1], polls[2], polls[3]],
        '2019-11-22T14:00:03.000Z',
      ),
    )

    vi.setSystemTime(new Date('2019-11-22T14:00:03.000Z'))
    publishLiveUpdate(LiveUpdateTopic.POLLS)
    await flushPromises()

    expect(titlesIn('poll-section-open')).toEqual(['Poll 3'])
    expect(titlesIn('poll-section-closed')).toEqual([
      'Poll 1',
      'Poll 4',
      'Poll 2',
    ])
  })

  it('should fetch the results once when an open poll ends', async () => {
    fakeClock()
    setLiveUpdatesConnected(true)
    const $polls = mockPolls()
    await renderPage()
    const closedPoll3 = createPoll(3, '2019-11-22T14:30:00.000Z', 2)
    $polls.apiList.mockResolvedValue(
      payload(
        [polls[0], polls[1], closedPoll3, polls[3]],
        '2019-11-22T14:30:01.000Z',
      ),
    )

    vi.setSystemTime(new Date('2019-11-22T14:30:01.000Z'))
    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($polls.apiList).toHaveBeenCalledTimes(2)
    expect(titlesIn('poll-section-open')).toEqual(['Poll 1'])
    expect(titlesIn('poll-section-closed')).toEqual([
      'Poll 3',
      'Poll 4',
      'Poll 2',
    ])

    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect($polls.apiList).toHaveBeenCalledTimes(2)
  })

  it('should not fetch again when the server sent no results for an ended poll', async () => {
    fakeClock()
    setLiveUpdatesConnected(true)
    const $polls = mockPolls()
    await renderPage()

    vi.setSystemTime(new Date('2019-11-22T14:30:01.000Z'))
    await vi.advanceTimersByTimeAsync(pollInterval * 4)

    expect($polls.apiList).toHaveBeenCalledTimes(2)
  })

  it('should not fetch while the polls only run on', async () => {
    fakeClock()
    setLiveUpdatesConnected(true)
    const $polls = mockPolls()
    await renderPage()

    await vi.advanceTimersByTimeAsync(pollInterval * 4)

    expect($polls.apiList).toHaveBeenCalledOnce()
  })

  it('should reload the polls on a live update', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const $polls = mockPolls()
    await renderPage()
    $polls.apiList.mockResolvedValue(payload([polls[0]]))

    publishLiveUpdate(LiveUpdateTopic.POLLS)
    await flushPromises()

    expect($polls.apiList).toHaveBeenCalledTimes(2)
    expect(titlesIn('poll-section-open')).toEqual(['Poll 1'])
    expect(screen.queryByTestId('poll-section-closed')).not.toBeInTheDocument()
  })

  it('should keep the polls when reloading fails', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const $polls = mockPolls()
    await renderPage()
    $polls.apiList.mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.POLLS)
    await flushPromises()

    expect(titlesIn('poll-section-open')).toEqual(['Poll 3', 'Poll 1'])
  })

  it.each([
    ['logs in', null, 5],
    ['logs out', 5, null],
  ])(
    'should reload the polls when the user %s',
    async (_name, userIdBefore, userIdAfter) => {
      vi.useFakeTimers({ now, toFake: ['Date'] })
      const { user } = useUser()
      user.value.userId = userIdBefore
      const $polls = mockPolls()
      await renderPage()

      user.value.userId = userIdAfter
      await flushPromises()

      expect($polls.apiList).toHaveBeenCalledTimes(2)
    },
  )

  it('should reload the polls once the user voted', async () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const $polls = mockPolls()
    await renderPage()

    await userEvent.click(screen.getByRole('button', { name: 'voted Poll 1' }))

    expect($polls.apiList).toHaveBeenCalledTimes(2)
  })

  describe('managing', () => {
    it('should not offer to add a poll without permission', async () => {
      vi.useFakeTimers({ now, toFake: ['Date'] })
      mockPolls()

      await renderPage()

      expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    })

    it('should add a poll and reload', async () => {
      vi.useFakeTimers({ now, toFake: ['Date'] })
      const $polls = mockPolls({ isAllowedToAdd: true })
      await renderPage()

      await userEvent.click(screen.getByTestId('dialog-open-add'))

      expect(screen.getByTestId('dialog-data')).toHaveTextContent('new poll')

      await userEvent.click(screen.getByRole('button', { name: 'dialog save' }))

      expect($polls.apiList).toHaveBeenCalledTimes(2)
    })

    it('should edit the poll of a card and reload', async () => {
      vi.useFakeTimers({ now, toFake: ['Date'] })
      const $polls = mockPolls({ isAllowedToUpdate: true })
      await renderPage()

      await userEvent.click(screen.getByRole('button', { name: 'edit Poll 3' }))

      expect(screen.getByTestId('dialog-data')).toHaveTextContent('Poll 3')

      await userEvent.click(screen.getByRole('button', { name: 'dialog edit' }))

      expect($polls.apiList).toHaveBeenCalledTimes(2)
    })

    it('should not mount the dialog without permission to add or edit', async () => {
      vi.useFakeTimers({ now, toFake: ['Date'] })
      mockPolls()
      await renderPage()

      await userEvent.click(screen.getByRole('button', { name: 'edit Poll 3' }))

      expect(screen.queryByTestId('dialog-poll')).not.toBeInTheDocument()
    })

    it('should delete a poll after confirming and reload', async () => {
      vi.useFakeTimers({ now, toFake: ['Date'] })
      const $polls = mockPolls()
      await renderPage()

      await userEvent.click(
        screen.getByRole('button', { name: 'delete Poll 2' }),
      )
      expect(
        await screen.findByTestId('dialog-confirm-text'),
      ).toHaveTextContent('dialog.confirm.textNamed')
      await userEvent.click(screen.getByRole('button', { name: 'form.delete' }))

      expect($polls.apiDelete).toHaveBeenCalledWith(2)
      expect($polls.apiList).toHaveBeenCalledTimes(2)
    })

    it('should close a poll after confirming and reload', async () => {
      vi.useFakeTimers({ now, toFake: ['Date'] })
      const $polls = mockPolls()
      await renderPage()

      await userEvent.click(
        screen.getByRole('button', { name: 'close Poll 1' }),
      )
      expect(
        await screen.findByText('pages.poll.closeDialog.header'),
      ).toBeInTheDocument()
      expect(
        screen.getByText('pages.poll.closeDialog.text {"title":"Poll 1"}'),
      ).toBeInTheDocument()
      await userEvent.click(
        screen.getByRole('button', { name: 'pages.poll.closeDialog.confirm' }),
      )

      expect($polls.apiClose).toHaveBeenCalledWith(1)
      expect($polls.apiDelete).not.toHaveBeenCalled()
      expect($polls.apiList).toHaveBeenCalledTimes(2)
    })

    it('should not reload when closing fails', async () => {
      vi.useFakeTimers({ now, toFake: ['Date'] })
      const $polls = mockPolls()
      $polls.apiClose.mockResolvedValue(null)
      await renderPage()

      await userEvent.click(
        screen.getByRole('button', { name: 'close Poll 1' }),
      )
      await userEvent.click(
        await screen.findByRole('button', {
          name: 'pages.poll.closeDialog.confirm',
        }),
      )

      expect($polls.apiList).toHaveBeenCalledOnce()
    })
  })
})
