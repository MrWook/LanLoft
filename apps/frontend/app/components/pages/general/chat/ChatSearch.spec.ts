// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  ChatConversationKind,
  type ChatSearchPayload,
} from '@repo/shared/src/api/general/chat/chat.schema'
import useApiCall from '~/composables/utils/useApiCall'
import renderComponent from '~~/tests/utils/renderComponent'
import ChatSearch from './ChatSearch.vue'

vi.mock('~/composables/utils/useApiCall')

const payload = (): ChatSearchPayload => ({
  users: [{ id: 7, nickname: 'Gordon' }],
  groups: [{ id: 4, name: 'Gordon fans' }],
  messages: [
    {
      id: 31,
      conversationId: 10,
      conversationKind: ChatConversationKind.ROOM,
      conversationName: 'general',
      authorId: 7,
      authorName: 'Gordon',
      createdAt: '2026-12-25T10:00:00.000Z',
      body: 'who wants to play Gordon later',
    },
  ],
})

const renderSearch = (
  props: {
    onPickUser?: (userId: number) => void
    onPickMessage?: (conversationId: number, messageId: number) => void
  } = {},
) =>
  renderComponent(ChatSearch, {
    props: { nicknameOf: () => undefined, ...props },
  })

const typeTerm = async (text: string) => {
  await fireEvent.update(screen.getByLabelText('pages.chat.search'), text)
}

describe('ChatSearch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockResolvedValue(payload())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('searches after 3 characters with a debounce of 300 ms', async () => {
    renderSearch()

    await typeTerm('go')
    await vi.advanceTimersByTimeAsync(1000)
    expect(useApiCall).not.toHaveBeenCalled()

    await typeTerm('gor')
    await vi.advanceTimersByTimeAsync(299)
    expect(useApiCall).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)

    expect(useApiCall).toHaveBeenCalledTimes(1)
    expect(vi.mocked(useApiCall).mock.calls.at(0)?.[1].query).toEqual({
      q: 'gor',
    })
  })

  it('shows three sections', async () => {
    renderSearch()

    await typeTerm('gordon')
    await vi.advanceTimersByTimeAsync(300)

    await waitFor(() => {
      expect(screen.getByTestId('chat-search-users')).toBeVisible()
    })
    expect(screen.getByTestId('chat-search-groups')).toBeVisible()
    expect(screen.getByTestId('chat-search-messages')).toBeVisible()
  })

  it('marks the term in the hit', async () => {
    renderSearch()

    await typeTerm('gordon')
    await vi.advanceTimersByTimeAsync(300)

    await waitFor(() => {
      expect(screen.getByTestId('chat-search-message')).toBeVisible()
    })
    const marks = screen
      .getByTestId('chat-search-message')
      .querySelectorAll('[data-testid="chat-mark"]')
    expect(Array.from(marks).map(({ textContent }) => textContent)).toEqual([
      'Gordon',
    ])
  })

  it('opens a direct message for a user hit', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onPickUser = vi.fn<(userId: number) => void>()
    renderSearch({ onPickUser })

    await typeTerm('gordon')
    await vi.advanceTimersByTimeAsync(300)
    await user.click(await screen.findByTestId('chat-search-user'))

    expect(onPickUser).toHaveBeenCalledWith(7)
  })

  it('opens a message hit at its place', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onPickMessage =
      vi.fn<(conversationId: number, messageId: number) => void>()
    renderSearch({ onPickMessage })

    await typeTerm('gordon')
    await vi.advanceTimersByTimeAsync(300)
    await user.click(await screen.findByTestId('chat-search-message'))

    expect(onPickMessage).toHaveBeenCalledWith(10, 31)
  })
})
