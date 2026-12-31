// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { screen, within } from '@testing-library/vue'
import {
  ChatConversationKind,
  ChatOwnerFeature,
  type ChatConversation,
} from '@repo/shared/src/api/general/chat/chat.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import usePresence from '~/composables/usePresence'
import ChatSidebar from './ChatSidebar.vue'

vi.mock('~/composables/usePresence')

const conversation = (
  overrides: Partial<ChatConversation> = {},
): ChatConversation => ({
  id: 1,
  kind: ChatConversationKind.ROOM,
  name: 'General',
  partnerId: null,
  ownerId: null,
  isFeatureOwned: false,
  isReadOnly: false,
  ownerFeature: null,
  memberIds: [],
  unreadCount: 0,
  mentionCount: 0,
  lastMessageId: null,
  lastReadMessageId: null,
  ...overrides,
})

const renderSidebar = (
  conversations: ChatConversation[],
  onlineIds: number[] = [],
) => {
  vi.mocked(usePresence).mockReturnValue({
    presenceOf: (userId) => ({
      userId,
      state: onlineIds.includes(userId) ? 'online' : 'offline',
      doNotDisturb: false,
    }),
    onlineIds: computed(() => new Set(onlineIds)),
  })
  return renderComponent(ChatSidebar, {
    props: {
      conversations,
      openId: null,
      nicknameOf: (id: number) => (id === 8 ? 'Bert' : undefined),
      canWrite: true,
    },
  })
}

describe('ChatSidebar', () => {
  beforeEach(() => {
    vi.mocked(usePresence).mockReset()
  })

  it('shows the unread badge as 10+ above 10 and the mention badge as @2', () => {
    renderSidebar([
      conversation({ id: 1, unreadCount: 11 }),
      conversation({ id: 3, name: 'Lan', unreadCount: 10 }),
      conversation({ id: 2, name: 'Crew', unreadCount: 3, mentionCount: 2 }),
    ])

    expect(
      within(screen.getByTestId('chat-conversation-1')).getByText('10+'),
    ).toBeVisible()
    expect(
      within(screen.getByTestId('chat-conversation-3')).getByText('10'),
    ).toBeVisible()
    const crew = within(screen.getByTestId('chat-conversation-2'))
    expect(crew.getByText('3')).toBeVisible()
    expect(crew.getByText('@2')).toBeVisible()
  })

  it('shows a megaphone for a read-only room', () => {
    renderSidebar([
      conversation({ id: 1, isReadOnly: true }),
      conversation({ id: 2, name: 'Lan' }),
    ])

    expect(
      within(screen.getByTestId('chat-conversation-1')).getByTestId(
        'chat-read-only-icon',
      ),
    ).toBeVisible()
    expect(
      within(screen.getByTestId('chat-conversation-2')).queryByTestId(
        'chat-read-only-icon',
      ),
    ).toBeNull()
  })

  it("shows the tournament icon for a team's group", () => {
    renderSidebar([
      conversation({
        id: 4,
        kind: ChatConversationKind.GROUP,
        name: 'Red · Cup',
        isFeatureOwned: true,
        ownerFeature: ChatOwnerFeature.TOURNAMENT_TEAM,
      }),
    ])

    expect(
      within(screen.getByTestId('chat-conversation-4')).getByTestId(
        'chat-feature-icon',
      ),
    ).toBeVisible()
  })

  it('shows no feature icon for a chat group of people', () => {
    renderSidebar([
      conversation({ id: 4, kind: ChatConversationKind.GROUP, name: 'Crew' }),
    ])

    expect(screen.queryByTestId('chat-feature-icon')).not.toBeInTheDocument()
  })

  it('shows no badge without unread messages', () => {
    renderSidebar([conversation()])

    expect(screen.queryByTestId('chat-unread-badge')).not.toBeInTheDocument()
  })

  it('shows a green dot for an online direct-message partner', () => {
    renderSidebar(
      [
        conversation({
          id: 3,
          kind: ChatConversationKind.DIRECT,
          name: null,
          partnerId: 8,
        }),
      ],
      [8],
    )

    const direct = within(screen.getByTestId('chat-conversation-3'))
    expect(direct.getByText('Bert')).toBeVisible()
    expect(direct.getByTestId('presence-dot')).toHaveClass(
      'presence-dot--online',
    )
  })

  it('shows the dot of an offline partner in red', () => {
    renderSidebar([
      conversation({
        id: 3,
        kind: ChatConversationKind.DIRECT,
        name: null,
        partnerId: 8,
      }),
    ])

    expect(screen.getByTestId('presence-dot')).toHaveClass(
      'presence-dot--offline',
    )
  })

  it('says so below each empty section of chat groups and direct messages', () => {
    renderSidebar([conversation()])

    expect(
      screen.getByTestId(`chat-empty-${ChatConversationKind.GROUP}`),
    ).toHaveTextContent('pages.chat.noGroups')
    expect(
      screen.getByTestId(`chat-empty-${ChatConversationKind.DIRECT}`),
    ).toHaveTextContent('pages.chat.noDirect')
    expect(screen.queryByText('pages.chat.noConversations')).toBeNull()
  })

  it('says it once without any conversation', () => {
    renderSidebar([])

    expect(screen.getByText('pages.chat.noConversations')).toBeVisible()
    expect(screen.queryByText('pages.chat.noGroups')).toBeNull()
  })
})
