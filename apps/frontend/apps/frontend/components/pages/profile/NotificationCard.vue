<template>
  <LayoutWidget
    :title="$t('pages.profile.notifications.title')"
    :enable-header="true"
    :enable-content="true"
    data-testid="profile-notifications"
  >
    <template #widget-content>
      <template v-if="$optIn.supported.value">
        <VSwitch
          :model-value="$optIn.enabled.value"
          :label="$t('pages.profile.notifications.label')"
          :loading="isLoading"
          :disabled="isLoading"
          color="primary"
          hide-details
          @update:model-value="toggle"
        />
        <p class="text-body-2 mt-2">
          {{
            $optIn.enabled.value && $optIn.pushAvailable.value
              ? $t('pages.profile.notifications.push')
              : $t('pages.profile.notifications.hint')
          }}
        </p>
      </template>
      <p v-else>{{ $t('pages.profile.notifications.unsupported') }}</p>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import useNotificationOptIn from '~/composables/utils/useNotificationOptIn'

const $optIn = useNotificationOptIn()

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
