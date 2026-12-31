// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type {
  ChatMessage,
  ChatUser,
} from '@repo/shared/src/api/general/chat/chat.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ChatComposer from './ChatComposer.vue'

const candidates: ChatUser[] = [
  { id: 5, nickname: 'Anna' },
  { id: 6, nickname: 'Bert' },
]

const original: ChatMessage = {
  id: 9,
  conversationId: 1,
  authorId: 5,
  authorNickname: 'Anna',
  body: 'first line\nsecond line',
  createdAt: '2026-12-22T10:00:00.000Z',
  editedAt: null,
  deletedAt: null,
  replyTo: null,
  reactions: [],
  mentionedUserIds: [],
}

const renderComposer = (replyTo: ChatMessage | null = null) =>
  renderComponent(ChatComposer, {
    props: { candidates, onlineIds: new Set<number>(), replyTo },
    global: { stubs: { ChatEmojiPicker: true } },
  })

describe('ChatComposer', () => {
  it('sends on Enter and breaks the line on Shift+Enter', async () => {
    const user = userEvent.setup()
    const view = renderComposer()
    const input = screen.getByTestId('chat-composer-input')

    await user.type(input, 'hello{Shift>}{Enter}{/Shift}world')

    expect(input).toHaveValue('hello\nworld')
    expect(view.emitted().send).toBeUndefined()

    await user.type(input, '{Enter}')

    expect(view.emitted().send).toEqual([
      [{ body: 'hello\nworld', reply: undefined }],
    ])
    expect(input).toHaveValue('')
  })

  it('sends nothing for a text of whitespace', async () => {
    const user = userEvent.setup()
    const view = renderComposer()

    await user.type(screen.getByTestId('chat-composer-input'), '  {Enter}')

    expect(view.emitted().send).toBeUndefined()
  })

  it('wraps the selection in ** for bold', async () => {
    const user = userEvent.setup()
    renderComposer()
    const input = screen.getByTestId('chat-composer-input')
    if (!(input instanceof HTMLTextAreaElement)) {
      throw new Error('the composer input is a textarea')
    }

    await user.type(input, 'say hello now')
    input.setSelectionRange(4, 9)
    await user.click(screen.getByTestId('chat-format-bold'))

    expect(input).toHaveValue('say **hello** now')
  })

  it('suggests the conversation’s people after @ and inserts <@id>', async () => {
    const user = userEvent.setup()
    const view = renderComposer()
    const input = screen.getByTestId('chat-composer-input')

    await user.type(input, 'hi @An')

    expect(screen.getByText('Anna')).toBeVisible()
    expect(screen.queryByText('Bert')).not.toBeInTheDocument()

    await user.click(screen.getByText('Anna'))

    expect(input).toHaveValue('hi <@5> ')

    await user.type(input, '{Enter}')

    expect(view.emitted().send).toEqual([
      [{ body: 'hi <@5> ', reply: undefined }],
    ])
  })

  it('shows the quoted message and the ping switch on reply', async () => {
    const user = userEvent.setup()
    const view = renderComposer(original)

    expect(screen.getByTestId('chat-composer-reply')).toHaveTextContent(
      'pages.chat.replyingTo',
    )
    expect(screen.getByTestId('chat-composer-reply')).toHaveTextContent(
      'first line',
    )
    expect(screen.getByTestId('chat-composer-reply')).not.toHaveTextContent(
      'second line',
    )
    expect(screen.getByText('pages.chat.pingReplied')).toBeVisible()

    await user.type(screen.getByTestId('chat-composer-input'), 'ok{Enter}')

    expect(view.emitted().send).toEqual([
      [{ body: 'ok', reply: { messageId: 9, ping: true } }],
    ])
  })

  it('counts down to 4000 characters', async () => {
    const user = userEvent.setup()
    renderComposer()

    await user.type(screen.getByTestId('chat-composer-input'), 'abc')

    expect(screen.getByTestId('chat-composer-counter')).toHaveTextContent(
      '3997',
    )
  })
})
