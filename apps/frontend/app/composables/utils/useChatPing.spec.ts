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
import type { NotificationPreferencesPayload } from '@repo/shared/src/api/profile/notificationPreferences.schema'
import { NotificationArea } from '@repo/shared/src/api/notificationAreas'
import useApiCall from '~/composables/utils/useApiCall'
import useChatPing, { useChatPingPreferences } from './useChatPing'

vi.mock('~/composables/usePresence')
vi.mock('~/composables/utils/useChatSound')
vi.mock('~/composables/utils/useApiCall')
const checkPermissionByRouteName = vi.hoisted(() => vi.fn(() => true))
vi.mock('~/composables/usePermissions', () => ({
  default: () => ({ checkPermissionByRouteName }),
}))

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

  describe('loadPreferences', () => {
    // the preferences of whoever used the tab before, who muted the chat
    const previous = {
      mutedAreas: [NotificationArea.CHAT],
    } as unknown as NotificationPreferencesPayload

    beforeEach(() => {
      checkPermissionByRouteName.mockReturnValue(true)
      useChatPingPreferences().value = previous
    })

    it('should drop the preferences of the previous user without the permission to read them', async () => {
      checkPermissionByRouteName.mockReturnValue(false)

      await useChatPing().loadPreferences()

      expect(useChatPingPreferences().value).toBeNull()
      expect(useApiCall).not.toHaveBeenCalled()
      useChatPing().notify(message, context)
      expect(ping).toHaveBeenCalledWith(5)
    })

    it('should drop the preferences of the previous user when the load fails', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)

      await useChatPing().loadPreferences()

      expect(useChatPingPreferences().value).toBeNull()
    })

    it('should keep the preferences it loaded', async () => {
      const loaded = {
        mutedAreas: [],
      } as unknown as NotificationPreferencesPayload
      vi.mocked(useApiCall).mockResolvedValue(loaded)

      await useChatPing().loadPreferences()

      expect(useChatPingPreferences().value).toEqual(loaded)
    })
  })
})
