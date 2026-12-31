// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import {
  ChatConversationKind,
  ChatOwnerFeature,
  type ChatConversation,
} from '@repo/shared/src/api/general/chat/chat.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ChatSidebar from './ChatSidebar.vue'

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
) =>
  renderComponent(ChatSidebar, {
    props: {
      conversations,
      openId: null,
      onlineIds: new Set(onlineIds),
      nicknameOf: (id: number) => (id === 8 ? 'Bert' : undefined),
      canWrite: true,
    },
  })

describe('ChatSidebar', () => {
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
    expect(direct.getByTestId('chat-online-dot')).toBeVisible()
  })

  it('shows no dot for an offline partner', () => {
    renderSidebar([
      conversation({
        id: 3,
        kind: ChatConversationKind.DIRECT,
        name: null,
        partnerId: 8,
      }),
    ])

    expect(screen.queryByTestId('chat-online-dot')).not.toBeInTheDocument()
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
