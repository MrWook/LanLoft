// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { screen } from '@testing-library/vue'
import type { ChatMessage as ChatMessageEntry } from '@repo/shared/src/api/general/chat/chat.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ChatMessageList from './ChatMessageList.vue'

const message = (
  id: number,
  createdAt = '2026-12-22T10:00:00.000Z',
): ChatMessageEntry => ({
  id,
  conversationId: 1,
  authorId: 5,
  authorNickname: 'Anna',
  body: `message ${String(id)}`,
  createdAt,
  editedAt: null,
  deletedAt: null,
  replyTo: null,
  reactions: [],
  mentionedUserIds: [],
})

const baseProps = {
  conversationId: 1,
  hasOlder: false,
  loadOlder: vi.fn(),
  hasNewer: false,
  loadNewer: vi.fn(),
  viewerId: 1,
  blockedIds: new Set<number>(),
  canWrite: true,
  canModerate: false,
  canBlock: true,
  canPin: false,
  pinnedIds: new Set<number>(),
  focusId: null,
  isRoom: true,
  nicknameOf: (): string | undefined => undefined,
}

const renderList = (messages: readonly ChatMessageEntry[]) =>
  renderComponent(ChatMessageList, {
    props: { ...baseProps, messages },
    global: { stubs: { ChatMessage: true } },
  })

// The observers of the specs never call back, so whatever arrives was said by the list itself. Before the first emit
// the event has no entry at all.
const atBottomEvents = (view: ReturnType<typeof renderList>): unknown[][] => {
  const events: Partial<Record<string, unknown[][]>> = view.emitted()
  return events.atBottom ?? []
}

describe('ChatMessageList', () => {
  it('says it is at the bottom once it scrolled a fresh conversation down', async () => {
    const view = renderList([])

    await view.rerender({ messages: [message(1), message(2)] })

    expect(atBottomEvents(view).at(-1)).toEqual([true])
  })

  it('says it is at the bottom when it mounts with the messages already there', () => {
    const view = renderList([message(1), message(2)])

    expect(atBottomEvents(view).at(-1)).toEqual([true])
  })

  it('says it is at the bottom for the next conversation as well', async () => {
    const view = renderList([message(1)])

    await view.rerender({ conversationId: 2, messages: [] })
    const before = atBottomEvents(view).length
    await view.rerender({ conversationId: 2, messages: [message(3)] })

    expect(atBottomEvents(view).length).toBeGreaterThan(before)
    expect(atBottomEvents(view).at(-1)).toEqual([true])
  })

  describe('day dividers', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    // the party's zone is Berlin, so 23:30 UTC of the 22nd is already the 23rd there
    it('names today, yesterday and an older day once each', () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-23T12:00:00.000Z'))
      renderList([
        message(1, '2026-12-20T10:00:00.000Z'),
        message(2, '2026-12-20T11:00:00.000Z'),
        message(3, '2026-12-22T10:00:00.000Z'),
        message(4, '2026-12-22T23:30:00.000Z'),
      ])

      expect(
        screen
          .getAllByTestId('chat-day-divider')
          .map(({ textContent }) => textContent.trim()),
      ).toEqual([
        'dayHeading 2026-12-20T10:00:00.000Z',
        'pages.chat.yesterday',
        'pages.chat.today',
      ])
    })
  })

  describe('with a window that ends before the newest message', () => {
    const window = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, index) => message(from + index))

    it('does not pull the reader to the bottom when a page is appended', async () => {
      const view = renderComponent(ChatMessageList, {
        props: { ...baseProps, messages: window(10, 20), hasNewer: true },
        global: { stubs: { ChatMessage: true } },
      })
      await flushPromises()
      const emitted = atBottomEvents(view).length

      await view.rerender({ messages: window(10, 30) })
      await flushPromises()

      expect(atBottomEvents(view)).toHaveLength(emitted)
    })

    it('scrolls to the bottom when the newest page replaces the window', async () => {
      const view = renderComponent(ChatMessageList, {
        props: { ...baseProps, messages: window(10, 20), hasNewer: true },
        global: { stubs: { ChatMessage: true } },
      })
      await flushPromises()
      const emitted = atBottomEvents(view).length

      await view.rerender({ messages: window(80, 90), hasNewer: false })
      await flushPromises()

      expect(atBottomEvents(view).length).toBeGreaterThan(emitted)
    })
  })

  describe('with a focused message', () => {
    // the real message carries its id on its root and marks itself while highlighted
    const MessageStub = {
      props: ['message', 'isHighlighted'],
      template:
        '<div :data-message-id="message.id" :data-highlighted="isHighlighted" tabindex="-1" />',
    }
    const renderFocusList = (messages: readonly ChatMessageEntry[]) =>
      renderComponent(ChatMessageList, {
        props: { ...baseProps, messages },
        global: { stubs: { ChatMessage: MessageStub } },
      })

    it('scrolls to and highlights a loaded message', async () => {
      const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
      scrollIntoView.mockClear()
      const view = renderFocusList([message(1), message(2), message(3)])

      await view.rerender({ focusId: 2 })
      await flushPromises()

      expect(scrollIntoView).toHaveBeenCalledTimes(1)
      expect(scrollIntoView.mock.contexts.at(0)).toBe(
        view.container.querySelector('[data-message-id="2"]'),
      )
      expect(
        view.container
          .querySelector('[data-message-id="2"]')
          ?.getAttribute('data-highlighted'),
      ).toBe('true')
      expect(
        view.container
          .querySelector('[data-message-id="1"]')
          ?.getAttribute('data-highlighted'),
      ).not.toBe('true')
    })

    it('waits for a message that is not loaded yet', async () => {
      const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
      const view = renderFocusList([message(1)])
      await view.rerender({ focusId: 5 })
      await flushPromises()
      scrollIntoView.mockClear()

      await view.rerender({ messages: [message(1), message(5)] })
      await flushPromises()

      expect(scrollIntoView.mock.contexts.at(0)).toBe(
        view.container.querySelector('[data-message-id="5"]'),
      )
    })
  })
})
