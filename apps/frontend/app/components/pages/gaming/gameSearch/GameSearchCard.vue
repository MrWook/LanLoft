<template>
  <LayoutWidget
    :title="search.gameName"
    :enable-content-actions="actions.length > 0"
    wrap-title
    :class="{ 'game-search-card--own': isOwn }"
    class="game-search-card"
    data-testid="game-search-card"
  >
    <template #widget-header-action>
      <VChip
        :color="search.status === GameSearchStatus.OPEN ? 'primary' : 'success'"
        size="small"
        variant="tonal"
        class="mr-4"
        data-testid="game-search-status"
      >
        {{ $t(`pages.gameSearch.status.${search.status}`) }}
      </VChip>
    </template>
    <template #widget-content>
      <!-- the name in the header describes the box art -->
      <ImageWithFallback
        v-if="search.gameEtiId"
        :src="getGameImage($config.public.imageUrl, search.gameEtiId)"
        alt=""
        cover
        height="140"
        class="mb-3"
        data-testid="game-search-cover"
      />
      <p v-if="search.note" class="mb-3" data-testid="game-search-note">
        {{ search.note }}
      </p>
      <div class="game-search-card__line">
        <VIcon :icon="mdiAccountGroupOutline" size="small" />
        <span data-testid="game-search-players-count">
          {{
            $t('pages.gameSearch.players', {
              count: search.players.length,
              max: search.maxPlayers,
            })
          }}
        </span>
        <VChip
          v-if="isFull"
          color="warning"
          size="x-small"
          variant="tonal"
          data-testid="game-search-full"
        >
          {{ $t('pages.gameSearch.full') }}
        </VChip>
      </div>
      <div class="game-search-card__line text-medium-emphasis">
        <VIcon :icon="mdiClockOutline" size="small" />
        <time :datetime="search.createdAt" data-testid="game-search-since">
          {{ $t('pages.gameSearch.since', { time: postedAt }) }}
        </time>
      </div>
      <!-- the running servers of the game, so the players know where to meet -->
      <div
        v-for="server in servers"
        :key="server"
        class="game-search-card__line"
        data-testid="game-search-server"
      >
        <VIcon :icon="mdiServerNetwork" size="small" />
        <span>{{ server }}</span>
        <CopyToClipboard
          :model-value="server"
          :label="$t('pages.gameSearch.copyServer', { address: server })"
        />
      </div>
      <!-- in the order they joined, so the creator is the first -->
      <ul class="game-search-card__players">
        <li
          v-for="player in search.players"
          :key="player.id"
          class="game-search-card__player"
          data-testid="game-search-player"
        >
          <span
            :class="{ 'font-weight-bold': player.id === user.userId }"
            data-testid="game-search-player-name"
          >
            {{ player.displayName }}
          </span>
          <PresenceDot :user-id="player.id" />
          <VChip
            v-if="player.id === user.userId"
            color="primary"
            size="x-small"
            variant="flat"
            data-testid="game-search-you"
          >
            {{ $t('pages.gameSearch.you') }}
          </VChip>
          <VChip
            v-if="player.id === search.creatorUserId"
            :prepend-icon="mdiCrownOutline"
            size="x-small"
            variant="outlined"
            data-testid="game-search-creator"
          >
            {{ $t('pages.gameSearch.creator') }}
          </VChip>
        </li>
      </ul>
    </template>
    <template #widget-content-action>
      <VSpacer />
      <VBtn
        v-for="action in actions"
        :key="action"
        :color="buttonStyles[action].color"
        :variant="buttonStyles[action].variant"
        :loading="pendingAction === action"
        :disabled="isBusy && pendingAction !== action"
        :data-testid="`game-search-${action}`"
        @click="$emit('action', action)"
      >
        {{ $t(`pages.gameSearch.actions.${action}`) }}
      </VBtn>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import {
  mdiAccountGroupOutline,
  mdiClockOutline,
  mdiCrownOutline,
  mdiServerNetwork,
} from '@mdi/js'
import PresenceDot from '~/components/PresenceDot.vue'
import CopyToClipboard from '~/components/common/CopyToClipboard.vue'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import useTimeZone from '~/composables/useTimeZone'
import useUser from '~/composables/useUser'
import formatDayTime from '~/utils/formatDayTime'
import pollInterval from '~/utils/pollInterval'
import getGameImage from '~/utils/getGameImage'
import { freeSlots, type GameSearchAction } from '~/utils/gameSearchActions'
import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'

interface Props {
  search: GameSearchEntry
  // what the viewer may do, see gameSearchActions
  actions: GameSearchAction[]
  // the action of this card whose call is on its way
  pendingAction?: GameSearchAction | null
  // a call of any card is on its way, the grid takes no second one meanwhile
  isBusy?: boolean
  // the addresses of the game's servers that are online, as the poll knows them (ip:port, or the ip alone)
  servers?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  pendingAction: null,
  isBusy: false,
  servers: () => [],
})
defineEmits<{
  action: [action: GameSearchAction]
}>()

const $config = useRuntimeConfig()
const $i18n = useI18n()
const { inTimeZone } = useTimeZone()
const { user } = useUser()

// The viewer plays in this search, so their card stands out among the others
const isOwn = computed(() =>
  props.search.players.some((player) => player.id === user.value.userId),
)

// A running search has started with the players it has, only an open one is waiting for more
const isFull = computed(
  () =>
    props.search.status === GameSearchStatus.OPEN &&
    freeSlots(props.search) === 0,
)

// The time of day like the timetable shows it, with the weekday once it is no longer today's; the clock only moves it
// there after midnight, it doesn't tick as "x minutes ago"
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
const postedAt = computed(() =>
  formatDayTime({
    date: props.search.createdAt,
    now: now.value,
    inTimeZone: inTimeZone.value,
    weekday: (date) => $i18n.d(date, 'weekDayShort'),
  }),
)

// the actions that bring the search forward stand out, the ones that end it or take someone out of it are red or plain
const buttonStyles: Record<
  GameSearchAction,
  { color?: string; variant: 'flat' | 'text' }
> = {
  join: { color: 'primary', variant: 'flat' },
  start: { color: 'primary', variant: 'flat' },
  reopen: { variant: 'text' },
  finish: { variant: 'text' },
  leave: { variant: 'text' },
  cancel: { color: 'error', variant: 'text' },
  remove: { color: 'error', variant: 'text' },
}
</script>

<style lang="scss" scoped>
.game-search-card {
  // the actions stay at the bottom, so the buttons of a row line up
  display: flex;
  flex-direction: column;

  :deep(.v-card-text) {
    flex-grow: 1;
  }
}

.game-search-card--own {
  // a frame, as a tint alone would vanish behind the box art
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}

.game-search-card__line {
  display: flex;
  align-items: center;
  column-gap: 8px;
  margin-top: 4px;
}

.game-search-card__players {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.game-search-card__player {
  display: flex;
  align-items: center;
  column-gap: 6px;
}
</style>
