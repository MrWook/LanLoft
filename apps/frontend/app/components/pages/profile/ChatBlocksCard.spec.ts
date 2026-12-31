// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { ChatUser } from '@repo/shared/src/api/general/chat/chat.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import { useChatUnreadState } from '~/composables/useChatUnread'
import ChatBlocksCard from './ChatBlocksCard.vue'

vi.mock('~/composables/utils/useApiCall')

let blocked: ChatUser[]

describe('ChatBlocksCard', () => {
  beforeEach(() => {
    blocked = [
      { id: 2, nickname: 'Alyx' },
      { id: 3, nickname: 'Barney' },
    ]
    vi.mocked(useApiCall)
      .mockReset()
      .mockImplementation(async (url: string, options) => {
        if (options.method === 'delete') {
          blocked = blocked.filter(
            ({ id }) => `/profile/chat-blocks/${id}` !== url,
          )
          return true
        }
        return blocked
      })
  })

  it('should not render without the permission to block', () => {
    renderComponent(ChatBlocksCard)

    expect(screen.queryByTestId('profile-chat-blocks')).not.toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should list the blocked attendees and unblock one', async () => {
    grantPermissions('chatBlocks')
    renderComponent(ChatBlocksCard)

    expect(await screen.findByText('Alyx')).toBeVisible()
    expect(screen.getByText('Barney')).toBeVisible()

    // the buttons are in the order of the list
    const [firstUnblock] = screen.getAllByRole('button', {
      name: 'pages.profile.chatBlocks.unblock',
    })
    await userEvent.click(firstUnblock)

    expect(useApiCall).toHaveBeenCalledWith('/profile/chat-blocks/2', {
      method: 'delete',
    })
    await waitFor(() => {
      expect(screen.queryByText('Alyx')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Barney')).toBeVisible()
  })

  it('should tell the menu badge whom it leaves out of the count', async () => {
    grantPermissions('chatBlocks')
    renderComponent(ChatBlocksCard)
    await screen.findByText('Alyx')

    expect(useChatUnreadState().value.blockedIds).toEqual([2, 3])

    const [firstUnblock] = screen.getAllByRole('button', {
      name: 'pages.profile.chatBlocks.unblock',
    })
    await userEvent.click(firstUnblock)

    await waitFor(() => {
      expect(useChatUnreadState().value.blockedIds).toEqual([3])
    })
    // The unblocked author's messages count again, which only the server can count.
    expect(useChatUnreadState().value.refreshRequests).toBe(1)
  })

  it('should say that nobody is blocked', async () => {
    grantPermissions('chatBlocks')
    blocked = []
    renderComponent(ChatBlocksCard)

    expect(
      await screen.findByText('pages.profile.chatBlocks.none'),
    ).toBeVisible()
  })
})
