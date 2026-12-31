<template>
  <div v-if="canRead" data-testid="profile-notification-preferences">
    <h3 class="text-subtitle-1 mt-4">
      {{ $t('pages.profile.notifications.areasTitle') }}
    </h3>
    <p class="text-body-2">
      {{ $t('pages.profile.notifications.areasHint') }}
    </p>
    <template v-if="isLoaded">
      <VSwitch
        v-for="area in areas"
        :key="area"
        :model-value="!mutedAreas.includes(area)"
        :label="$t(`pages.profile.notifications.areas.${area}`)"
        :disabled="isSaving || !canEdit"
        color="primary"
        density="compact"
        hide-details
        @update:model-value="toggleArea(area, $event)"
      />
      <h3 class="text-subtitle-1 mt-4">
        {{ $t('pages.profile.notifications.quietTitle') }}
      </h3>
      <p class="text-body-2">
        {{ $t('pages.profile.notifications.quietHint') }}
      </p>
      <VRadioGroup
        :model-value="mode"
        :disabled="isSaving || !canEdit"
        hide-details
        @update:model-value="pickMode"
      >
        <VRadio
          :value="QuietHoursMode.DEFAULT"
          :label="
            $t('pages.profile.notifications.quietDefault', {
              hours: defaultHours,
            })
          "
          color="primary"
        />
        <VRadio
          :value="QuietHoursMode.CUSTOM"
          :label="$t('pages.profile.notifications.quietCustom')"
          color="primary"
        />
        <VRow v-if="mode === QuietHoursMode.CUSTOM" class="ml-4 mb-1">
          <VCol cols="6" sm="4">
            <VTextField
              v-model="start"
              :label="$t('pages.profile.notifications.quietStart')"
              :disabled="!canEdit"
              type="time"
              hide-details
              @update:model-value="saveCustom"
            />
          </VCol>
          <VCol cols="6" sm="4">
            <VTextField
              v-model="end"
              :label="$t('pages.profile.notifications.quietEnd')"
              :disabled="!canEdit"
              type="time"
              hide-details
              @update:model-value="saveCustom"
            />
          </VCol>
          <VCol cols="12" class="text-body-2 pt-0">
            {{ $t('pages.profile.notifications.quietCustomHint') }}
          </VCol>
        </VRow>
        <VRadio
          :value="QuietHoursMode.OFF"
          :label="$t('pages.profile.notifications.quietOff')"
          color="primary"
        />
      </VRadioGroup>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type {
  NotificationPreferencesBody,
  NotificationPreferencesPayload,
} from '@repo/shared/src/api/profile/notificationPreferences.schema'
import {
  NOTIFICATION_AREAS,
  NOTIFICATION_AREA_PERMISSIONS,
  NotificationArea,
  QUIET_TIME_PATTERN,
  QuietHoursMode,
} from '@repo/shared/src/api/notificationAreas'
import {
  NOTIFICATION_PATHS,
  NotificationKey,
} from '@repo/shared/src/api/notificationPaths'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { useChatPingPreferences } from '~/composables/utils/useChatPing'
import useUser from '~/composables/useUser'

const $i18n = useI18n()
const { user } = useUser()
const { checkPermissionByRouteName, checkIfRouteIsAllowed } = usePermissions()
const canRead = computed(() =>
  checkPermissionByRouteName('profileNotificationsDetail'),
)
const canEdit = computed(() =>
  checkPermissionByRouteName('profileNotificationsEdit'),
)

const apiPath = '/profile/notifications'
// No success text under this path: the switches show the saved state themselves.
const messagePath = 'pages.profile.notifications.preferences'
// An area shows only while a page its pushes open is open to the user: the others send them nothing, and a switch for
// them would only be noise. An area without such a page (the announcements) always shows. A muted area that is hidden
// stays muted, as the saves send the whole list.
const areaPaths = (area: NotificationArea) => {
  return Object.values(NotificationKey)
    .filter((key) => NOTIFICATION_AREAS[key] === area)
    .map((key) => NOTIFICATION_PATHS[key].split('?')[0] ?? '')
}
const areas = computed(() => {
  return Object.values(NotificationArea).filter((area) => {
    // An area whose recipients hold a permission is no use to a user without it, whatever pages they can open
    const permission = NOTIFICATION_AREA_PERMISSIONS[area]
    if (permission !== undefined && !checkPermissionByRouteName(permission)) {
      return false
    }
    const paths = areaPaths(area)
    return (
      paths.length === 0 || paths.some((path) => checkIfRouteIsAllowed(path))
    )
  })
})
const timePattern = new RegExp(QUIET_TIME_PATTERN)

const stored = ref<NotificationPreferencesPayload | null>(null)
// The chat's blip follows the saved preferences in this tab without a reload.
const chatPingPreferences = useChatPingPreferences()
const isLoaded = computed(() => stored.value !== null)
const mutedAreas = ref<NotificationArea[]>([])
const mode = ref<QuietHoursMode>(QuietHoursMode.DEFAULT)
const start = ref('')
const end = ref('')
const isSaving = ref(false)

const defaultHours = computed(() => {
  const hours = stored.value?.defaultQuietHours
  return hours
    ? `${hours.start}–${hours.end}`
    : $i18n.t('pages.profile.notifications.quietDefaultNone')
})

// The local state follows the stored preferences, also after a refused save, so no switch shows what is not stored.
const apply = (preferences: NotificationPreferencesPayload) => {
  stored.value = preferences
  chatPingPreferences.value = preferences
  mutedAreas.value = [...preferences.mutedAreas]
  mode.value = preferences.quietHours.mode
  if (preferences.quietHours.mode === QuietHoursMode.CUSTOM) {
    start.value = preferences.quietHours.start
    end.value = preferences.quietHours.end
  }
}

const load = async () => {
  const response = await useApiCall<NotificationPreferencesPayload>(
    apiPath,
    { method: 'get' },
    messagePath,
  )
  if (response) {
    apply(response)
  }
}

// Only the answer to the newest request counts: an older one arriving late would put stale values over the newer edit.
const newestRequest = useNewestRequest()
const save = async (body: NotificationPreferencesBody) => {
  isSaving.value = true
  const response = await newestRequest(() =>
    useApiCall<NotificationPreferencesPayload>(
      apiPath,
      { method: 'put', body },
      messagePath,
    ),
  )
  // an older request, whose answer is of no use
  if (response === undefined) {
    return
  }
  isSaving.value = false
  if (response) {
    // The fields already show what was sent. Taking the mode and times of the answer would reset an own-hours choice
    // that is not complete, and so not stored, yet.
    stored.value = response
    chatPingPreferences.value = response
    return
  }
  if (stored.value) {
    apply(stored.value)
  }
}

const toggleArea = async (area: NotificationArea, isOn: boolean | null) => {
  const muted = isOn
    ? mutedAreas.value.filter((entry) => entry !== area)
    : [...mutedAreas.value, area]
  mutedAreas.value = muted
  await save({ mutedAreas: muted, quietHours: currentNight() })
}

// The night as the fields hold it, custom only with two valid times: the backend refuses anything else.
const currentNight = (): NotificationPreferencesBody['quietHours'] => {
  if (
    mode.value === QuietHoursMode.CUSTOM &&
    timePattern.test(start.value) &&
    timePattern.test(end.value)
  ) {
    return {
      mode: QuietHoursMode.CUSTOM,
      start: start.value,
      end: end.value,
    }
  }
  // Until both times are valid the stored night stays in force. The fields only show once it is loaded.
  return stored.value?.quietHours ?? { mode: QuietHoursMode.DEFAULT }
}

const pickMode = async (picked: QuietHoursMode | null) => {
  if (!picked) {
    return
  }
  mode.value = picked
  if (picked === QuietHoursMode.CUSTOM) {
    await saveCustom()
    return
  }
  await save({ mutedAreas: mutedAreas.value, quietHours: { mode: picked } })
}

const saveCustom = async () => {
  const isComplete =
    timePattern.test(start.value) && timePattern.test(end.value)
  if (!isComplete) {
    return
  }
  await save({ mutedAreas: mutedAreas.value, quietHours: currentNight() })
}

// Nothing is requested while the viewer has to change the password: the backend refuses everything but that change
// until then, and the toast of that refusal would cover the one of the login. The change on this page clears the flag.
const canLoad = computed(() => canRead.value && !user.value.mustChangePassword)
onMounted(async () => {
  if (canLoad.value) {
    await load()
  }
})
watch(canLoad, async (isLoadable) => {
  if (isLoadable && !isLoaded.value) {
    await load()
  }
})
</script>
