<template>
  <!-- nothing for a logged-out viewer or one without a part in the weekend yet, so the home page doesn't head an empty
       block; a header like the other sections of the home page, so it doesn't read as a part of the announcements -->
  <VRow v-if="isShown" data-testid="weekend-section">
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="weekend"
        is-section
        :title="$t('pages.weekend.title')"
      />
    </VCol>
    <VCol cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <ul class="weekend-rows">
            <li
              v-if="matches.length"
              data-testid="weekend-match"
              class="weekend-row"
            >
              <VIcon :icon="mdiTrophyOutline" class="weekend-row__icon" />
              <div class="weekend-row__body">
                <!-- a link per match, they belong to different tournaments -->
                <NuxtLink
                  v-for="entry in matches"
                  :key="entry.key"
                  :to="entry.link"
                  class="weekend-link"
                >
                  <span class="weekend-row__label">
                    {{ $t('pages.weekend.match') }}
                  </span>
                  <span>
                    <strong>{{ entry.tournamentName }}</strong>
                    <!-- the template drops the space between the name and the round, which would run them together -->
                    {{ ' ' }}
                    <span class="text-medium-emphasis">
                      {{ $t(entry.round.key, entry.round.params ?? {}) }}
                    </span>
                  </span>
                  <span v-if="entry.opponents">
                    {{
                      $t('pages.tournaments.home.against', {
                        names: entry.opponents,
                      })
                    }}
                  </span>
                  <span class="weekend-row__footer">
                    <VChip
                      :color="entry.statusColor"
                      size="x-small"
                      variant="tonal"
                    >
                      {{
                        $t(`pages.tournaments.matchStatuses.${entry.status}`)
                      }}
                    </VChip>
                    <span
                      v-if="entry.server"
                      class="text-body-2 text-medium-emphasis"
                    >
                      {{
                        $t('pages.weekend.server', { address: entry.server })
                      }}
                    </span>
                  </span>
                </NuxtLink>
              </div>
            </li>

            <li
              v-if="reminders.length"
              data-testid="weekend-reminders"
              class="weekend-row"
            >
              <VIcon :icon="mdiBellOutline" class="weekend-row__icon" />
              <NuxtLink to="/gaming/timetable" class="weekend-link">
                <span class="weekend-row__label">
                  {{ $t('pages.weekend.reminders') }}
                </span>
                <span v-for="entry in reminders" :key="entry.id">
                  <span class="text-medium-emphasis">
                    {{ $d(new Date(entry.start), 'weekDayShort') }}
                    {{ time(entry.start) }}
                  </span>
                  {{ entry.title }}
                </span>
              </NuxtLink>
            </li>

            <li
              v-if="hasOrdersRow"
              data-testid="weekend-orders"
              class="weekend-row"
            >
              <VIcon :icon="mdiFoodOutline" class="weekend-row__icon" />
              <NuxtLink to="/general/orders" class="weekend-link">
                <span v-if="orders.length" class="weekend-row__footer">
                  <span>
                    {{
                      $t(
                        'pages.weekend.orders',
                        { count: orders.length },
                        orders.length,
                      )
                    }}
                  </span>
                  <!-- the first is the one to pick up, or the next to be made -->
                  <OrderStatusChip
                    v-if="nextOrder"
                    :status="nextOrder.status"
                    :is-locked="nextOrder.isLocked"
                  />
                </span>
                <span v-if="showBalance">
                  <span class="text-medium-emphasis">
                    {{ $t('pages.weekend.balance') }}
                  </span>
                  {{ $n((balance ?? 0) / 100, 'currency') }}
                </span>
              </NuxtLink>
            </li>

            <li v-if="shift" data-testid="weekend-shift" class="weekend-row">
              <VIcon :icon="mdiAccountClockOutline" class="weekend-row__icon" />
              <NuxtLink to="/general/duty" class="weekend-link">
                <span class="weekend-row__label">
                  {{
                    isShiftRunning
                      ? $t('pages.weekend.shiftNow')
                      : $t('pages.weekend.shift')
                  }}
                </span>
                <span>
                  {{ shift.title }}
                  <span class="text-medium-emphasis">
                    {{ $d(new Date(shift.start), 'weekDayShort') }}
                    {{ time(shift.start) }} – {{ time(shift.end) }}
                  </span>
                </span>
              </NuxtLink>
            </li>

            <li v-if="hasLoans" data-testid="weekend-loans" class="weekend-row">
              <VIcon :icon="mdiSwapHorizontal" class="weekend-row__icon" />
              <NuxtLink to="/general/board" class="weekend-link">
                <span
                  v-for="post in loans.borrowed"
                  :key="`borrowed-${post.id}`"
                >
                  {{
                    $t('pages.weekend.borrowed', {
                      title: post.title,
                      name: post.author.displayName,
                    })
                  }}
                </span>
                <span v-for="post in loans.lent" :key="`lent-${post.id}`">
                  {{
                    $t('pages.weekend.lent', {
                      title: post.title,
                      name: post.borrower?.displayName ?? '',
                    })
                  }}
                </span>
              </NuxtLink>
            </li>

            <li v-if="seat" data-testid="weekend-seat" class="weekend-row">
              <VIcon :icon="mdiSeatOutline" class="weekend-row__icon" />
              <NuxtLink to="/general/seating" class="weekend-link">
                <!-- a table needs no name, a seat at one without it names only the seat -->
                {{
                  seat.elementLabel
                    ? $t('pages.weekend.seat', {
                        seat: seat.seatLabel,
                        element: seat.elementLabel,
                      })
                    : $t('pages.weekend.seatOnly', { seat: seat.seatLabel })
                }}
              </NuxtLink>
            </li>
          </ul>
        </template>
      </LayoutWidget>
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import { format } from 'date-fns'
import {
  mdiAccountClockOutline,
  mdiBellOutline,
  mdiFoodOutline,
  mdiSeatOutline,
  mdiSwapHorizontal,
  mdiTrophyOutline,
} from '@mdi/js'
import OrderStatusChip from '~/components/pages/general/orders/OrderStatusChip.vue'
import {
  matchStatusColors,
  summaryRoundLabel,
} from '~/components/pages/gaming/tournaments/tournamentLabels'
import useMyWeekend from '~/composables/pages/general/useMyWeekend'
import useTimeZone from '~/composables/useTimeZone'
import useUser from '~/composables/useUser'
import pollInterval from '~/utils/pollInterval'

// Awaited, so the block is part of the server-rendered page and the home page doesn't shift when it appears
const weekend = await useMyWeekend()
const { matches: ownMatches, reminders, orders, balance, showBalance } = weekend
const nextOrder = computed(() => orders.value.at(0))
const { shift, loans, seat, isEmpty } = weekend

const { user } = useUser()
const { inTimeZone } = useTimeZone()

const isShown = computed(() => Boolean(user.value.userId) && !isEmpty.value)

const time = (date: string) =>
  format(new Date(date), 'HH:mm', { in: inTimeZone.value })

const matches = computed(() =>
  ownMatches.value.map((match) => ({
    key: `${match.tournamentId}-${match.matchId}`,
    link: `/gaming/tournaments/${match.tournamentId}?tab=matches`,
    tournamentName: match.tournamentName,
    round: summaryRoundLabel(match),
    // empty while the opponent of a match that waits for an earlier one is not known yet
    opponents: match.teams
      .filter((team) => !team.isOwn)
      .map((team) => team.name)
      .join(', '),
    status: match.status,
    statusColor: matchStatusColors[match.status],
    server: match.server,
  })),
)

const hasOrdersRow = computed(
  () => orders.value.length > 0 || showBalance.value,
)
const hasLoans = computed(
  () => loans.value.borrowed.length > 0 || loans.value.lent.length > 0,
)

// The shift leaves the block on the clock, so a running one is told apart on the same clock
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})
const isShiftRunning = computed(
  () =>
    shift.value !== null &&
    new Date(shift.value.start).getTime() <= now.value.getTime(),
)
</script>

<style lang="scss" scoped>
.weekend-rows {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.weekend-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.weekend-row__icon {
  flex: none;
  margin-top: 2px;
}

.weekend-row__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.weekend-row__label {
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.weekend-row__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

// a link as a whole, so the keyboard reaches the row and one click opens its page
.weekend-link {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  color: inherit;
  text-decoration: none;
  overflow-wrap: anywhere;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 4px;
    border-radius: 4px;
  }
}
</style>
