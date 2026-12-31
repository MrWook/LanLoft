// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

interface SendPayload {
  body: string
  reply: { messageId: number; ping: boolean } | undefined
}

// resolves whether the server took the message, like useChat's send
const onSend = vi.fn<(payload: SendPayload) => Promise<boolean>>()

const renderComposer = (
  replyTo: ChatMessage | null = null,
  conversationId = 1,
) =>
  renderComponent(ChatComposer, {
    props: {
      candidates,
      onlineIds: new Set<number>(),
      replyTo,
      conversationId,
      onSend,
    },
    global: { stubs: { ChatEmojiPicker: true } },
  })

const sentPayloads = () => onSend.mock.calls.map(([payload]) => payload)

describe('ChatComposer', () => {
  beforeEach(() => {
    onSend.mockReset()
    onSend.mockResolvedValue(true)
  })

  it('sends on Enter and breaks the line on Shift+Enter', async () => {
    const user = userEvent.setup()
    renderComposer()
    const input = screen.getByTestId('chat-composer-input')

    await user.type(input, 'hello{Shift>}{Enter}{/Shift}world')

    expect(input).toHaveValue('hello\nworld')
    expect(onSend).not.toHaveBeenCalled()

    await user.type(input, '{Enter}')

    expect(sentPayloads()).toEqual([{ body: 'hello\nworld', reply: undefined }])
    expect(input).toHaveValue('')
  })

  it('keeps the text when the send fails', async () => {
    onSend.mockResolvedValue(false)
    const user = userEvent.setup()
    renderComposer()
    const input = screen.getByTestId('chat-composer-input')

    await user.type(input, 'hello{Enter}')

    expect(onSend).toHaveBeenCalledOnce()
    expect(input).toHaveValue('hello')
  })

  it('sends once while the send is on its way', async () => {
    let finish: (isSent: boolean) => void = () => undefined
    onSend.mockReturnValue(
      new Promise<boolean>((resolve) => {
        finish = resolve
      }),
    )
    const user = userEvent.setup()
    renderComposer()
    const input = screen.getByTestId('chat-composer-input')

    await user.type(input, 'hello{Enter}{Enter}')
    expect(onSend).toHaveBeenCalledOnce()
    expect(input).toHaveValue('hello')

    finish(true)
    await vi.waitFor(() => {
      expect(input).toHaveValue('')
    })
  })

  it('keeps what was typed while the send was on its way', async () => {
    let finish: (isSent: boolean) => void = () => undefined
    onSend.mockReturnValue(
      new Promise<boolean>((resolve) => {
        finish = resolve
      }),
    )
    const user = userEvent.setup()
    renderComposer()
    const input = screen.getByTestId('chat-composer-input')

    await user.type(input, 'hello{Enter}')
    await user.type(input, ' and more')
    finish(true)

    await vi.waitFor(() => {
      expect(input).toHaveValue(' and more')
    })
  })

  it('keeps what was typed into the draft of a conversation left while sending', async () => {
    let finish: (isSent: boolean) => void = () => undefined
    onSend.mockReturnValue(
      new Promise<boolean>((resolve) => {
        finish = resolve
      }),
    )
    const user = userEvent.setup()
    const view = renderComposer(null, 1)
    const input = screen.getByTestId('chat-composer-input')

    await user.type(input, 'hello{Enter}')
    await user.type(input, ' again')
    await view.rerender({ conversationId: 2 })
    finish(true)
    await vi.waitFor(() => {
      expect(onSend).toHaveBeenCalledOnce()
    })
    await view.rerender({ conversationId: 1 })

    await vi.waitFor(() => {
      expect(input).toHaveValue(' again')
    })
  })

  it('keeps a draft per conversation', async () => {
    const user = userEvent.setup()
    const view = renderComposer(null, 1)
    const input = screen.getByTestId('chat-composer-input')

    await user.type(input, 'for one')
    await view.rerender({ conversationId: 2 })
    expect(input).toHaveValue('')

    await user.type(input, 'for two')
    await view.rerender({ conversationId: 1 })
    expect(input).toHaveValue('for one')

    await view.rerender({ conversationId: 2 })
    expect(input).toHaveValue('for two')
  })

  it('sends nothing for a text of whitespace', async () => {
    const user = userEvent.setup()
    renderComposer()

    await user.type(screen.getByTestId('chat-composer-input'), '  {Enter}')

    expect(onSend).not.toHaveBeenCalled()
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
    renderComposer()
    const input = screen.getByTestId('chat-composer-input')

    await user.type(input, 'hi @An')

    expect(screen.getByText('Anna')).toBeVisible()
    expect(screen.queryByText('Bert')).not.toBeInTheDocument()

    await user.click(screen.getByText('Anna'))

    expect(input).toHaveValue('hi <@5> ')

    await user.type(input, '{Enter}')

    expect(sentPayloads()).toEqual([{ body: 'hi <@5> ', reply: undefined }])
  })

  it('shows the quoted message and the ping switch on reply', async () => {
    const user = userEvent.setup()
    renderComposer(original)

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

    expect(sentPayloads()).toEqual([
      { body: 'ok', reply: { messageId: 9, ping: true } },
    ])
  })

  it('shows no counter while plenty of characters are left', async () => {
    const user = userEvent.setup()
    renderComposer()

    await user.type(screen.getByTestId('chat-composer-input'), 'abc')

    expect(screen.queryByTestId('chat-composer-counter')).toBeNull()
  })

  it('counts down the last 200 characters', async () => {
    const user = userEvent.setup()
    renderComposer()

    await user.click(screen.getByTestId('chat-composer-input'))
    await user.paste('a'.repeat(3850))

    const counter = screen.getByTestId('chat-composer-counter')
    expect(counter).toHaveTextContent('150')
    expect(counter).not.toHaveClass('text-error')
  })

  it('marks the counter red past the limit and refuses to send', async () => {
    const user = userEvent.setup()
    renderComposer()

    await user.click(screen.getByTestId('chat-composer-input'))
    await user.paste('a'.repeat(4010))

    const counter = screen.getByTestId('chat-composer-counter')
    expect(counter).toHaveTextContent('-10')
    expect(counter).toHaveClass('text-error')
    expect(screen.getByTestId('chat-composer-send')).toBeDisabled()
  })
})
