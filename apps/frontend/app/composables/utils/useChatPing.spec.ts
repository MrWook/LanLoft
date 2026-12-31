// @vitest-environment jsdom
import { computed, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  ChatMessage,
  Presence,
} from '@repo/shared/src/api/general/chat/chat.schema'
import useUser from '~/composables/useUser'
import usePresence from '~/composables/usePresence'
import useChatSound from '~/composables/utils/useChatSound'
import useChatPing from './useChatPing'

vi.mock('~/composables/usePresence')
vi.mock('~/composables/utils/useChatSound')

const ping = vi.fn<(id: number) => Promise<void>>()
const silence = vi.fn<(id: number) => void>()

const message: ChatMessage = {
  id: 5,
  conversationId: 1,
  authorId: 2,
  authorNickname: 'Other',
  body: 'hi',
  createdAt: '2026-12-23T10:00:00.000Z',
  editedAt: null,
  deletedAt: null,
  replyTo: null,
  reactions: [],
  mentionedUserIds: [],
}

const noOnline = () => computed(() => new Set<number>())

const context = { isRoom: false, isBlocked: false, isWatched: false }

const ownPresence = (doNotDisturb: boolean): Presence => ({
  userId: 1,
  state: 'online',
  doNotDisturb,
})

describe('useChatPing', () => {
  beforeEach(() => {
    ping.mockReset()
    ping.mockResolvedValue(undefined)
    silence.mockReset()
    vi.mocked(useChatSound).mockReturnValue({
      isEnabled: ref(true),
      toggle: vi.fn(),
      ping,
      silence,
    })
    const { user } = useUser()
    user.value.userId = 1
    vi.mocked(usePresence).mockReturnValue({
      presenceOf: () => ownPresence(false),
      onlineIds: noOnline(),
    })
  })

  it('plays the blip for a direct message', () => {
    useChatPing().notify(message, context)

    expect(ping).toHaveBeenCalledWith(5)
  })

  it('stays silent while do not disturb holds', () => {
    vi.mocked(usePresence).mockReturnValue({
      presenceOf: () => ownPresence(true),
      onlineIds: noOnline(),
    })

    useChatPing().notify(message, context)

    expect(ping).not.toHaveBeenCalled()
  })
})
