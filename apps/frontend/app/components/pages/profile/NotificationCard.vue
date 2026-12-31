<template>
  <LayoutWidget
    :title="$t('pages.profile.notifications.title')"
    :enable-header="true"
    :enable-content="true"
    data-testid="profile-notifications"
  >
    <!-- empty until mounted, like the server's render, which can't know what the browser offers -->
    <template v-if="$optIn.checked.value" #widget-content>
      <template v-if="$optIn.supported.value">
        <VSwitch
          :model-value="$optIn.enabled.value"
          :label="$t('pages.profile.notifications.label')"
          :loading="isLoading"
          :disabled="isLoading || $optIn.blocked.value"
          color="primary"
          hide-details
          @update:model-value="toggle"
        />
        <p class="text-body-2 mt-2">
          {{ hint }}
        </p>
      </template>
      <p v-else-if="$optIn.insecure.value">
        {{ $t('pages.profile.notifications.insecure') }}
      </p>
      <p v-else>{{ $t('pages.profile.notifications.unsupported') }}</p>
      <!-- the blip of the chat is no notification, so it needs no browser support -->
      <VSwitch
        :model-value="chatSound.isEnabled.value"
        :label="$t('pages.profile.notifications.chatSound')"
        color="primary"
        hide-details
        @update:model-value="chatSound.toggle"
      />
      <p class="text-body-2 mt-2">
        {{ $t('pages.profile.notifications.chatSoundHint') }}
      </p>
      <!-- also without push: the chime of the open tab follows the preferences -->
      <NotificationPreferences />
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import NotificationPreferences from '~/components/pages/profile/NotificationPreferences.vue'
import useChatSound from '~/composables/utils/useChatSound'
import useNotificationOptIn from '~/composables/utils/useNotificationOptIn'

const $i18n = useI18n()
const $optIn = useNotificationOptIn()
const chatSound = useChatSound()

const hint = computed(() => {
  if ($optIn.blocked.value) {
    return $i18n.t('pages.profile.notifications.blocked')
  }
  return $optIn.enabled.value && $optIn.pushAvailable.value
    ? $i18n.t('pages.profile.notifications.push')
    : $i18n.t('pages.profile.notifications.hint')
})

const isLoading = ref(false)
const toggle = async (isOn: boolean | null) => {
  isLoading.value = true
  try {
    await (isOn ? $optIn.enable() : $optIn.disable())
  } finally {
    isLoading.value = false
  }
}
</script>
