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
            <PresenceDot :user-id="attendee.id" />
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
          <CopyToClipboard
            :model-value="handle.value"
            :copied-message="$t('pages.attendees.copied')"
            :label="
              $t('pages.attendees.copyHandle', {
                platform: $t(`pages.attendees.platforms.${handle.platform}`),
              })
            "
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
        <NuxtLink
          v-for="tournament in attendee.tournaments"
          :key="tournament.id"
          :to="`/gaming/tournaments/${tournament.id}`"
          class="attendee-tournament"
        >
          <VChip size="small" class="attendee-tournament-chip mr-1 mt-1">
            {{ tournament.name }}
          </VChip>
        </NuxtLink>
      </div>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { mdiSeat } from '@mdi/js'
import PresenceDot from '~/components/PresenceDot.vue'
import CopyToClipboard from '~/components/common/CopyToClipboard.vue'
import type { AttendeeEntry } from '@repo/shared/src/api/general/attendees/listAttendees.schema'

const props = defineProps<{ attendee: AttendeeEntry }>()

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

// The link around the chip is the only focusable element, so the chip has no link state of its own. A long tournament
// name wraps inside the chip instead of being cut off at the card's edge.
.attendee-tournament {
  display: inline-block;
  max-width: 100%;
  text-decoration: none;
  vertical-align: top;
}

.attendee-tournament-chip {
  height: auto;
  min-height: 24px;
  max-width: 100%;
  padding-block: 2px;
  white-space: normal;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.attendee-tournament:hover .attendee-tournament-chip,
.attendee-tournament:focus-visible .attendee-tournament-chip {
  text-decoration: underline;
}
</style>
