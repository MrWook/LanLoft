// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { ChatMessage as ChatMessageEntry } from '@repo/shared/src/api/general/chat/chat.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ChatMessage from './ChatMessage.vue'

const message = (
  overrides: Partial<ChatMessageEntry> = {},
): ChatMessageEntry => ({
  id: 1,
  conversationId: 1,
  authorId: 5,
  authorNickname: 'Anna',
  body: 'hello there',
  createdAt: '2026-12-22T10:00:00.000Z',
  editedAt: null,
  deletedAt: null,
  replyTo: null,
  reactions: [],
  mentionedUserIds: [],
  ...overrides,
})

const renderMessage = (
  props: {
    message?: ChatMessageEntry
    previous?: ChatMessageEntry
    isBlocked?: boolean
    viewerId?: number
    canPin?: boolean
    isPinned?: boolean
    isReadOnly?: boolean
    canModerate?: boolean
    nicknameOf?: (id: number) => string | undefined
  } = {},
) =>
  renderComponent(ChatMessage, {
    props: {
      message: message(),
      viewerId: 1,
      isBlocked: false,
      canWrite: true,
      canModerate: false,
      canBlock: true,
      nicknameOf: (id: number): string | undefined => {
        const names: Record<number, string> = { 1: 'Me', 5: 'Anna' }
        return names[id]
      },
      ...props,
    },
    global: { stubs: { ChatEmojiPicker: true } },
  })

describe('ChatMessage', () => {
  it('hides Reply in a read-only room for a non-moderator', () => {
    renderMessage({ isReadOnly: true })

    expect(screen.queryByTestId('chat-message-reply')).toBeNull()
  })

  it('keeps Reply in a read-only room for a moderator', () => {
    renderMessage({ isReadOnly: true, canModerate: true })

    expect(screen.getByTestId('chat-message-reply')).toBeInTheDocument()
  })

  it('names the author and the replied author as the users list does after a rename', () => {
    renderMessage({
      message: message({
        replyTo: {
          messageId: 9,
          authorId: 6,
          authorNickname: 'Bert',
          firstLine: 'earlier',
        },
      }),
      nicknameOf: (id) => ({ 5: 'Annika', 6: 'Berta' })[id],
    })

    expect(screen.getByTestId('chat-message-header')).toHaveTextContent(
      'Annika',
    )
    expect(screen.getByTestId('chat-message-quote')).toHaveTextContent('Berta')
  })

  it('keeps the loaded names of authors the users list doesn’t know', () => {
    renderMessage({
      message: message({
        replyTo: {
          messageId: 9,
          authorId: 6,
          authorNickname: 'Bert',
          firstLine: 'earlier',
        },
      }),
      nicknameOf: () => undefined,
    })

    expect(screen.getByTestId('chat-message-header')).toHaveTextContent('Anna')
    expect(screen.getByTestId('chat-message-quote')).toHaveTextContent('Bert')
  })

  it('shows (edited)', () => {
    renderMessage({
      message: message({ editedAt: '2026-12-22T10:01:00.000Z' }),
    })

    expect(screen.getByText('pages.chat.edited')).toBeVisible()
  })

  it('shows message deleted in place of the body', () => {
    renderMessage({
      message: message({ body: '', deletedAt: '2026-12-22T10:02:00.000Z' }),
    })

    expect(screen.getByText('pages.chat.messageDeleted')).toBeVisible()
    expect(screen.queryByTestId('chat-message-body')).not.toBeInTheDocument()
  })

  it('collapses a blocked author’s message behind show', async () => {
    const user = userEvent.setup()
    renderMessage({ isBlocked: true })

    expect(screen.queryByText('hello there')).not.toBeInTheDocument()
    expect(screen.getByText('pages.chat.blockedMessage')).toBeVisible()

    await user.click(screen.getByText('pages.chat.show'))

    expect(screen.getByText('hello there')).toBeVisible()
  })

  it('highlights a message that mentions the viewer', () => {
    renderMessage({
      message: message({ body: 'hi <@1>', mentionedUserIds: [1] }),
    })

    expect(screen.getByTestId('chat-message')).toHaveClass(
      'chat-message--mentioned',
    )
    expect(screen.getByText('@Me')).toHaveClass('chat-mention--self')
  })

  it('does not highlight a message that mentions someone else', () => {
    renderMessage({ message: message({ mentionedUserIds: [7] }) })

    expect(screen.getByTestId('chat-message')).not.toHaveClass(
      'chat-message--mentioned',
    )
  })

  it('groups messages of one author within 5 minutes', () => {
    const previous = message({ id: 1, createdAt: '2026-12-22T10:00:00.000Z' })
    renderMessage({
      previous,
      message: message({ id: 2, createdAt: '2026-12-22T10:04:59.000Z' }),
    })

    expect(screen.queryByTestId('chat-message-header')).not.toBeInTheDocument()
  })

  it.each([
    ['5 minutes later', { createdAt: '2026-12-22T10:05:00.000Z' }],
    ['another author', { authorId: 6, authorNickname: 'Bert' }],
  ])('starts a new header for %s', (_name, overrides) => {
    renderMessage({
      previous: message({ id: 1, createdAt: '2026-12-22T10:00:00.000Z' }),
      message: message({
        id: 2,
        createdAt: '2026-12-22T10:01:00.000Z',
        ...overrides,
      }),
    })

    expect(screen.getByTestId('chat-message-header')).toBeVisible()
  })

  it('shows the header of the first message', () => {
    renderMessage()

    expect(screen.getByTestId('chat-message-header')).toHaveTextContent('Anna')
  })

  it('shows Pin only when allowed', () => {
    const plain = renderMessage()
    expect(screen.queryByTestId('chat-message-pin')).toBeNull()
    plain.unmount()

    const pinnable = renderMessage({ canPin: true })
    expect(screen.getByLabelText('pages.chat.pin')).toBeVisible()
    pinnable.unmount()

    renderMessage({ canPin: true, isPinned: true })
    expect(screen.getByLabelText('pages.chat.unpin')).toBeVisible()
  })
})
