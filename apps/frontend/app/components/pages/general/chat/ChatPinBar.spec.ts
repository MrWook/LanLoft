// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { ChatPin } from '@repo/shared/src/api/general/chat/chat.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ChatPinBar from './ChatPinBar.vue'

const pin = (messageId: number, overrides: Partial<ChatPin> = {}): ChatPin => ({
  messageId,
  body: `pinned ${messageId}`,
  authorId: 2,
  authorName: 'Anna',
  pinnedAt: '2026-12-25T10:00:00.000Z',
  pinnedByName: 'orga',
  ...overrides,
})

const renderBar = (
  pins: ChatPin[],
  props: {
    canPin?: boolean
    blockedIds?: ReadonlySet<number>
    onJump?: (id: number) => void
    nicknameOf?: (id: number) => string | undefined
  } = {},
) =>
  renderComponent(ChatPinBar, {
    props: {
      pins,
      canPin: false,
      blockedIds: new Set<number>(),
      nicknameOf: () => undefined,
      ...props,
    },
  })

describe('ChatPinBar', () => {
  it('shows the newest pin and expands to all', async () => {
    const user = userEvent.setup()
    renderBar([pin(3), pin(2), pin(1)])

    expect(screen.getAllByTestId('chat-pin')).toHaveLength(1)
    expect(screen.getByText('pinned 3')).toBeVisible()

    await user.click(screen.getByTestId('chat-pin-toggle'))

    expect(screen.getAllByTestId('chat-pin')).toHaveLength(3)
    expect(screen.getByText('pinned 1')).toBeVisible()
  })

  it('names the author as the users list does after a rename', () => {
    renderBar([pin(3)], {
      nicknameOf: (id) => (id === 2 ? 'Annika' : undefined),
    })

    expect(screen.getByTestId('chat-pin-jump')).toHaveTextContent('Annika')
  })

  it('keeps the loaded name of an author the users list doesn’t know', () => {
    renderBar([pin(3)])

    expect(screen.getByTestId('chat-pin-jump')).toHaveTextContent('Anna')
  })

  it('jumps to the message on click', async () => {
    const user = userEvent.setup()
    const onJump = vi.fn<(id: number) => void>()
    renderBar([pin(3), pin(2)], { onJump })

    await user.click(screen.getByTestId('chat-pin-jump'))

    expect(onJump).toHaveBeenCalledWith(3)
  })

  it('hides with no pins', () => {
    renderBar([])

    expect(screen.queryByTestId('chat-pin-bar')).not.toBeInTheDocument()
  })

  it('offers the unpin only to who may pin', () => {
    const plain = renderBar([pin(1)])
    expect(screen.queryByTestId('chat-pin-unpin')).not.toBeInTheDocument()
    plain.unmount()

    renderBar([pin(1)], { canPin: true })
    expect(screen.getByTestId('chat-pin-unpin')).toBeVisible()
  })

  it('collapses the pin of a blocked author until it is shown', async () => {
    const user = userEvent.setup()
    renderBar([pin(1, { authorId: 5 })], { blockedIds: new Set([5]) })

    expect(screen.getByTestId('chat-pin-blocked')).toBeVisible()
    expect(screen.queryByText('pinned 1')).not.toBeInTheDocument()

    await user.click(screen.getByTestId('chat-pin-reveal'))

    expect(screen.getByText('pinned 1')).toBeVisible()
  })

  it('names the pin by its text for a screen reader', () => {
    renderBar([pin(1)])

    expect(screen.getByTestId('chat-pin-jump')).not.toHaveAttribute(
      'aria-label',
    )
  })
})
