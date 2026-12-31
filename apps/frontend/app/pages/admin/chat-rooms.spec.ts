// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { ChatRoom } from '@repo/shared/src/api/admin/chatRooms/chatRooms.schema'
import { CHAT_NAME_MAX_LENGTH } from '@repo/shared/src/api/general/chat/chat.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import {
  publishChatEvent,
  publishLiveUpdatesReconnect,
} from '~~/tests/utils/liveUpdates'
import ChatRoomsAdmin from './chat-rooms.vue'

vi.mock('~/composables/utils/useApiCall')

const room = (id: number, name: string | null, owner?: string): ChatRoom => ({
  id,
  name,
  position: id,
  ownerFeature: owner ?? null,
  ownerFeatureId: owner ? 1 : null,
  lastMessageId: null,
  isReadOnly: false,
  createdAt: '2026-12-22T10:00:00.000Z',
})

let rooms: ChatRoom[]

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))
const rowOf = (name: string) => {
  const row = table().getByText(name).closest('tr')
  if (!row) {
    throw new Error(`no row for ${name}`)
  }
  return within(row)
}

describe('chat rooms admin page', () => {
  beforeEach(() => {
    rooms = [room(1, 'Hall'), room(2, 'Kitchen'), room(3, 'Team A', 'team')]
    vi.mocked(useApiCall)
      .mockReset()
      .mockImplementation(async (url: string) => {
        if (url === '/admin/chat-rooms') {
          return { rooms }
        }
        return true
      })
    grantPermissions('chatRoomsManage')
  })

  it('should list only the rooms that no feature owns', async () => {
    await renderAsyncComponent(ChatRoomsAdmin)

    expect(rowOf('Hall')).toBeDefined()
    expect(rowOf('Kitchen')).toBeDefined()
    expect(table().queryByText('Team A')).toBeNull()
  })

  it('should create, rename, reorder and remove a room', async () => {
    await renderAsyncComponent(ChatRoomsAdmin)

    await userEvent.click(screen.getByTestId('dialog-open-add'))
    await userEvent.type(
      await screen.findByLabelText('pages.chatRooms.dialog.name'),
      '  Lounge ',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))
    await flushPromises()
    expect(useApiCall).toHaveBeenCalledWith('/admin/chat-rooms', {
      method: 'post',
      body: { name: 'Lounge', isReadOnly: false },
    })

    await userEvent.click(
      rowOf('Kitchen').getByRole('button', { name: 'editNamed' }),
    )
    const nameField = await screen.findByLabelText(
      'pages.chatRooms.dialog.name',
    )
    expect(nameField).toHaveValue('Kitchen')
    await userEvent.clear(nameField)
    await userEvent.type(nameField, 'Bar')
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))
    await flushPromises()
    expect(useApiCall).toHaveBeenCalledWith('/admin/chat-rooms/2', {
      method: 'put',
      body: { name: 'Bar', isReadOnly: false },
    })

    // the room of a feature is left out of the order, the backend refuses a list that names it
    await userEvent.click(rowOf('Kitchen').getByTestId('chat-room-move-up'))
    await flushPromises()
    expect(useApiCall).toHaveBeenCalledWith('/admin/chat-rooms/order', {
      method: 'put',
      body: { ids: [2, 1] },
    })

    await userEvent.click(
      rowOf('Hall').getByRole('button', { name: 'removeNamed' }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )
    await flushPromises()
    expect(useApiCall).toHaveBeenCalledWith('/admin/chat-rooms/1', {
      method: 'delete',
    })
  })

  it('should stop the name at the length the backend takes', async () => {
    await renderAsyncComponent(ChatRoomsAdmin)

    await userEvent.click(screen.getByTestId('dialog-open-add'))
    const nameField = await screen.findByLabelText(
      'pages.chatRooms.dialog.name',
    )
    await userEvent.type(nameField, 'a'.repeat(CHAT_NAME_MAX_LENGTH + 6))
    expect(nameField).toHaveValue('a'.repeat(CHAT_NAME_MAX_LENGTH))
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledWith('/admin/chat-rooms', {
      method: 'post',
      body: { name: 'a'.repeat(CHAT_NAME_MAX_LENGTH), isReadOnly: false },
    })
  })

  it('should not save a name of spaces alone', async () => {
    await renderAsyncComponent(ChatRoomsAdmin)

    await userEvent.click(screen.getByTestId('dialog-open-add'))
    await userEvent.type(
      await screen.findByLabelText('pages.chatRooms.dialog.name'),
      '   ',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))
    await flushPromises()

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalledWith(
      '/admin/chat-rooms',
      expect.objectContaining({ method: 'post' }) as unknown,
    )
  })

  it('should not move the first room up or the last one down', async () => {
    await renderAsyncComponent(ChatRoomsAdmin)

    expect(rowOf('Hall').getByTestId('chat-room-move-up')).toBeDisabled()
    expect(rowOf('Kitchen').getByTestId('chat-room-move-down')).toBeDisabled()
  })

  const listCalls = () =>
    vi
      .mocked(useApiCall)
      .mock.calls.filter(([url]) => url === '/admin/chat-rooms').length

  it('should load the rooms again once for the events of a reorder by another admin', async () => {
    await renderAsyncComponent(ChatRoomsAdmin)
    rooms = [...rooms, room(4, 'Lounge')]

    publishChatEvent({ kind: 'conversation.changed', conversationId: 1 })
    publishChatEvent({ kind: 'conversation.changed', conversationId: 2 })
    publishChatEvent({
      kind: 'message.deleted',
      conversationId: 1,
      messageId: 9,
    })

    expect(await table().findByText('Lounge')).toBeInTheDocument()
    expect(listCalls()).toBe(2)
  })

  it('should load the rooms again after a reconnect', async () => {
    await renderAsyncComponent(ChatRoomsAdmin)
    rooms = [...rooms, room(4, 'Lounge')]

    publishLiveUpdatesReconnect()
    await flushPromises()

    expect(table().getByText('Lounge')).toBeInTheDocument()
  })

  it('should load the rooms again after a refused reorder, so the next one sends the new list', async () => {
    await renderAsyncComponent(ChatRoomsAdmin)
    rooms = [...rooms, room(4, 'Lounge')]
    vi.mocked(useApiCall).mockImplementation(async (url: string) => {
      if (url === '/admin/chat-rooms') {
        return { rooms }
      }
      return null
    })

    await userEvent.click(rowOf('Kitchen').getByTestId('chat-room-move-up'))
    await flushPromises()

    expect(table().getByText('Lounge')).toBeInTheDocument()
    await userEvent.click(rowOf('Lounge').getByTestId('chat-room-move-up'))
    expect(useApiCall).toHaveBeenCalledWith('/admin/chat-rooms/order', {
      method: 'put',
      body: { ids: [1, 4, 2] },
    })
  })

  it('should load the rooms again after a failed edit or delete of a room gone meanwhile', async () => {
    await renderAsyncComponent(ChatRoomsAdmin)
    vi.mocked(useApiCall).mockImplementation(async (url: string) => {
      if (url === '/admin/chat-rooms') {
        return { rooms }
      }
      return null
    })
    rooms = [room(1, 'Hall')]

    await userEvent.click(
      rowOf('Kitchen').getByRole('button', { name: 'editNamed' }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.edit' }),
    )
    await flushPromises()
    expect(table().queryByText('Kitchen')).toBeNull()

    rooms = []
    await userEvent.click(
      rowOf('Hall').getByRole('button', { name: 'removeNamed' }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )
    await flushPromises()
    expect(table().queryByText('Hall')).toBeNull()
  })
})
