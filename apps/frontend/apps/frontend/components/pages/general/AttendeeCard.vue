<template>
  <LayoutWidget :enable-header="false" data-testid="attendee-card">
    <template #widget-content>
      <div class="attendee">
        <VAvatar
          :color="avatarColor"
          size="48"
          class="attendee-avatar"
          data-testid="attendee-avatar"
        >
          {{ initials }}
        </VAvatar>
        <div class="attendee-names">
          <div
            class="attendee-name text-subtitle-1"
            data-testid="attendee-name"
          >
            <template v-if="attendee.clanTag">
              [{{ attendee.clanTag }}]
            </template>
            {{ attendee.displayName }}
          </div>
          <div
            v-if="attendee.displayName !== attendee.username"
            class="text-body-2 text-medium-emphasis"
            data-testid="attendee-username"
          >
            {{ attendee.username }}
          </div>
        </div>
      </div>

      <div v-if="attendee.seat" class="mt-3">
        <NuxtLink
          :to="`/general/seating?seat=${attendee.seat.id}`"
          class="attendee-seat"
        >
          <VIcon :icon="mdiSeat" size="small" class="mr-1" />
          {{ $t('pages.attendees.seat', { label: attendee.seat.label }) }}
        </NuxtLink>
      </div>

      <div v-if="handles.length" class="mt-3">
        <div
          v-for="handle in handles"
          :key="handle.platform"
          class="attendee-handle d-flex align-center"
          data-testid="attendee-handle"
        >
          <span class="text-medium-emphasis mr-2">
            {{ $t(`pages.attendees.platforms.${handle.platform}`) }}
          </span>
          <span class="attendee-handle-value">{{ handle.value }}</span>
          <VBtn
            :icon="mdiContentCopy"
            :aria-label="
              $t('pages.attendees.copy', {
                platform: $t(`pages.attendees.platforms.${handle.platform}`),
              })
            "
            size="x-small"
            variant="text"
            @click="copy(handle.value)"
          />
        </div>
      </div>

      <div v-if="attendee.playing.length" class="mt-3">
        <div class="text-caption text-medium-emphasis">
          {{ $t('pages.attendees.playing') }}
        </div>
        <VChip
          v-for="game in attendee.playing"
          :key="game"
          size="small"
          class="mr-1 mt-1"
        >
          {{ game }}
        </VChip>
      </div>

      <div v-if="attendee.tournaments.length" class="mt-3">
        <div class="text-caption text-medium-emphasis">
          {{ $t('pages.attendees.tournaments') }}
        </div>
        <VChip
          v-for="tournament in attendee.tournaments"
          :key="tournament.id"
          size="small"
          class="mr-1 mt-1"
        >
          {{ tournament.name }}
        </VChip>
      </div>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { mdiContentCopy, mdiSeat } from '@mdi/js'
import { useI18n } from 'vue-i18n'
import useToast from '~/composables/utils/useToast'
import type { AttendeeEntry } from '@repo/shared/src/api/general/attendees/listAttendees.schema'

const props = defineProps<{ attendee: AttendeeEntry }>()

const $i18n = useI18n()
const $toast = useToast()

const platforms = ['steam', 'discord', 'battleNet', 'epic'] as const
const handles = computed(() =>
  platforms.flatMap((platform) => {
    const value = props.attendee[platform]
    return value ? [{ platform, value }] : []
  }),
)

// the first letters of the first two words
const initials = computed(() =>
  props.attendee.displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0].toUpperCase())
    .join(''),
)

const avatarColors = ['primary', 'secondary', 'success', 'info', 'warning']
// the same person gets the same colour on every screen
const avatarColor = computed(
  () => avatarColors[props.attendee.id % avatarColors.length],
)

const copy = async (value: string) => {
  await navigator.clipboard.writeText(value)
  $toast.success($i18n.t('pages.attendees.copied'))
}
</script>

<style lang="scss" scoped>
.attendee {
  display: flex;
  align-items: center;
  gap: 12px;
}

.attendee-names {
  min-width: 0;
}

.attendee-name,
.attendee-handle-value {
  overflow-wrap: anywhere;
}

.attendee-handle {
  min-width: 0;
}
</style>
