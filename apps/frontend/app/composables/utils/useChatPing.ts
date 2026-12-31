import type { Ref } from 'vue'
import { format } from 'date-fns'
import type { ChatMessage } from '@repo/shared/src/api/general/chat/chat.schema'
import {
  NotificationArea,
  QuietHoursMode,
} from '@repo/shared/src/api/notificationAreas'
import type { NotificationPreferencesPayload } from '@repo/shared/src/api/profile/notificationPreferences.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useChatSound from '~/composables/utils/useChatSound'
import usePermissions from '~/composables/usePermissions'
import usePresence from '~/composables/usePresence'
import useTimeZone from '~/composables/useTimeZone'
import useUser from '~/composables/useUser'

export interface ChatPingContext {
  isRoom: boolean
  isBlocked: boolean
  // the message's conversation is open in this tab, and the tab is the one the viewer looks at
  isWatched: boolean
}

const logFailure = (error: unknown) => {
  console.error(error)
}

// HH:mm strings of the same length compare like the minutes of the day, which is how the backend decides it too
const isWithinHours = (minuteOfDay: string, start: string, end: string) => {
  if (start === end) {
    return false
  }
  if (start < end) {
    return minuteOfDay >= start && minuteOfDay < end
  }
  return minuteOfDay >= start || minuteOfDay < end
}

// The viewer's notification preferences, shared by the chat page, the menu badge and the profile's form, which
// writes what it saved, so a mute or the quiet hours apply to the blip without a reload.
export const useChatPingPreferences =
  (): Ref<NotificationPreferencesPayload | null> =>
    useState<NotificationPreferencesPayload | null>(
      'chatPingPreferences',
      () => null,
    )

// Whether a new chat message plays the blip, decided like the push the server sends: never for the viewer's own
// message or a blocked author's, in a chat room only for a mention, and not while the chat area is muted, during
// the quiet hours or while do not disturb holds. A message the viewer looks at plays nothing and keeps the other tabs quiet as well.
export default function useChatPing(): {
  loadPreferences: () => Promise<void>
  notify: (message: ChatMessage, context: Readonly<ChatPingContext>) => void
} {
  const { user } = useUser()
  const { checkPermissionByRouteName } = usePermissions()
  const { inTimeZone } = useTimeZone()
  const { ping, silence } = useChatSound()
  const { presenceOf } = usePresence()
  const preferences = useChatPingPreferences()

  // Without the preferences nothing is muted, so a user who can't read them hears every message. The state may still
  // hold the preferences of whoever used the tab before, so a missing permission or a failed load clears it rather
  // than letting that mute and those quiet hours decide for this user.
  const loadPreferences = async (): Promise<void> => {
    if (!checkPermissionByRouteName('profileNotificationsDetail')) {
      preferences.value = null
      return
    }
    const payload = await useApiCall<NotificationPreferencesPayload>(
      '/profile/notifications',
      {},
    )
    preferences.value = payload ?? null
  }

  const isQuietNow = () => {
    const quietHours = preferences.value?.quietHours
    if (quietHours === undefined || quietHours.mode === QuietHoursMode.OFF) {
      return false
    }
    const hours =
      quietHours.mode === QuietHoursMode.CUSTOM
        ? quietHours
        : preferences.value?.defaultQuietHours
    if (!hours) {
      return false
    }
    const minuteOfDay = format(new Date(), 'HH:mm', { in: inTimeZone.value })
    return isWithinHours(minuteOfDay, hours.start, hours.end)
  }

  const isMuted = () => {
    return (
      preferences.value?.mutedAreas.includes(NotificationArea.CHAT) ?? false
    )
  }

  // like the push, the sound waits while the viewer's own do not disturb holds
  const isDoNotDisturb = () => {
    const viewerId = user.value.userId
    return viewerId !== null && presenceOf(viewerId)?.doNotDisturb === true
  }

  const notify = (
    message: ChatMessage,
    { isRoom, isBlocked, isWatched }: Readonly<ChatPingContext>,
  ): void => {
    const viewerId = user.value.userId
    if (message.authorId === viewerId || isBlocked) {
      return
    }
    const isMentioned =
      viewerId !== null && message.mentionedUserIds.includes(viewerId)
    if (isRoom && !isMentioned) {
      return
    }
    if (isWatched) {
      silence(message.id)
      return
    }
    if (isMuted() || isQuietNow() || isDoNotDisturb()) {
      return
    }
    ping(message.id).catch(logFailure)
  }

  return { loadPreferences, notify }
}
