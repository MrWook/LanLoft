// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import type { ChatMessage as ChatMessageEntry } from '@repo/shared/src/api/general/chat/chat.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ChatMessageList from './ChatMessageList.vue'

const message = (id: number): ChatMessageEntry => ({
  id,
  conversationId: 1,
  authorId: 5,
  authorNickname: 'Anna',
  body: `message ${String(id)}`,
  createdAt: '2026-12-22T10:00:00.000Z',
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
  viewerId: 1,
  blockedIds: new Set<number>(),
  canWrite: true,
  canModerate: false,
  canBlock: true,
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
})
