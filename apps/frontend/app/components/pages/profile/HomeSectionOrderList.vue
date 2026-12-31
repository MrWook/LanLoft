<template>
  <ul class="home-section-list">
    <li
      v-if="isTogglable"
      class="home-section-list__row"
      data-testid="home-section-announcements"
    >
      <VIcon :icon="mdiLock" size="small" />
      <span class="home-section-list__name">
        {{ $t('pages.home.sections.announcements') }}
      </span>
      <span class="text-body-2">{{ $t('pages.home.layout.fixed') }}</span>
    </li>
    <li
      v-for="(section, index) in sections"
      :key="section"
      class="home-section-list__row"
      :data-testid="`home-section-${section}`"
    >
      <VSwitch
        v-if="isTogglable"
        :model-value="!hidden.includes(section)"
        :label="$t(`pages.home.sections.${section}`)"
        color="primary"
        density="compact"
        hide-details
        :disabled="isDisabled"
        class="home-section-list__name"
        :data-testid="`home-section-${section}-toggle`"
        @update:model-value="emit('toggle', section, Boolean($event))"
      />
      <span v-else class="home-section-list__name">
        {{ $t(`pages.home.sections.${section}`) }}
      </span>
      <VBtn
        :icon="mdiArrowUp"
        :aria-label="
          $t('pages.home.layout.up', {
            section: $t(`pages.home.sections.${section}`),
          })
        "
        :disabled="isDisabled || index === 0"
        size="small"
        variant="text"
        :data-testid="`home-section-${section}-up`"
        @click="emit('move', section, -1)"
      />
      <VBtn
        :icon="mdiArrowDown"
        :aria-label="
          $t('pages.home.layout.down', {
            section: $t(`pages.home.sections.${section}`),
          })
        "
        :disabled="isDisabled || index === sections.length - 1"
        size="small"
        variant="text"
        :data-testid="`home-section-${section}-down`"
        @click="emit('move', section, 1)"
      />
    </li>
    <li
      v-if="isTogglable"
      class="home-section-list__row"
      data-testid="home-section-sponsors"
    >
      <VIcon :icon="mdiLock" size="small" />
      <span class="home-section-list__name">
        {{ $t('pages.home.sections.sponsors') }}
      </span>
      <span class="text-body-2">{{ $t('pages.home.layout.fixed') }}</span>
    </li>
  </ul>
</template>

<script lang="ts" setup>
import { mdiArrowDown, mdiArrowUp, mdiLock } from '@mdi/js'
import type { HomeSection } from '@repo/shared/src/api/admin/settings/settingsTypes'

const { hidden = [], isDisabled } = defineProps<{
  sections: readonly HomeSection[]
  hidden?: readonly HomeSection[]
  // Without it the list only orders, e.g. where the sections can't be hidden.
  isTogglable: boolean
  // While a save is in flight or the viewer may not edit.
  isDisabled?: boolean
}>()

const emit = defineEmits<{
  move: [section: HomeSection, direction: -1 | 1]
  toggle: [section: HomeSection, isShown: boolean]
}>()
</script>

<style lang="scss" scoped>
.home-section-list {
  display: flex;
  flex-direction: column;
  padding: 0;
  margin: 0;
  list-style: none;
}

.home-section-list__row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}

.home-section-list__name {
  flex: 1;
}
</style>
