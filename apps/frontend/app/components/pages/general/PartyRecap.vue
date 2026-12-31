<template>
  <LayoutWidgetGrid data-testid="party-recap">
    <LayoutWidget :title="$t('pages.recap.attendees')" wrap-title>
      <template #widget-content>
        <ul class="recap-list" data-testid="recap-attendees">
          <li class="recap-row">
            <span>{{ $t('pages.recap.registered') }}</span>
            <strong>{{ recap.attendees.registered }}</strong>
          </li>
          <!-- null while there is no check-in to count -->
          <li v-if="recap.attendees.checkedIn !== null" class="recap-row">
            <span>{{ $t('pages.recap.checkedIn') }}</span>
            <strong>{{ recap.attendees.checkedIn }}</strong>
          </li>
        </ul>
      </template>
    </LayoutWidget>

    <LayoutWidget :title="$t(texts.topGames)" wrap-title>
      <template #widget-content>
        <ol v-if="recap.topGames.length" class="recap-list">
          <li
            v-for="(game, index) in recap.topGames"
            :key="index"
            class="recap-row"
            data-testid="recap-game"
          >
            <span>{{ index + 1 }}. {{ game.name }}</span>
            <strong>
              {{
                $t('pages.recap.players', { count: game.players }, game.players)
              }}
            </strong>
          </li>
        </ol>
        <p v-else class="text-medium-emphasis" data-testid="recap-games-empty">
          {{ $t(texts.noGames) }}
        </p>
      </template>
    </LayoutWidget>

    <LayoutWidget :title="$t('pages.recap.orders')" wrap-title>
      <template #widget-content>
        <div v-if="recap.orders.count" data-testid="recap-orders">
          <div class="recap-row">
            <span>{{ $t('pages.recap.ordersDone') }}</span>
            <strong>{{ recap.orders.count }}</strong>
          </div>
          <template v-if="recap.orders.topItems.length">
            <h3 class="text-subtitle-2 mt-3" data-testid="recap-top-items">
              {{ $t('pages.recap.topItems') }}
            </h3>
            <ol class="recap-list">
              <li
                v-for="(item, index) in recap.orders.topItems"
                :key="index"
                class="recap-row"
                data-testid="recap-top-item"
              >
                <span>{{ item.name }}</span>
                <strong>
                  {{
                    $t(
                      'pages.recap.pieces',
                      { count: item.amount },
                      item.amount,
                    )
                  }}
                </strong>
              </li>
            </ol>
          </template>
        </div>
        <p v-else class="text-medium-emphasis" data-testid="recap-orders-empty">
          {{ $t(texts.noOrders) }}
        </p>
      </template>
    </LayoutWidget>

    <LayoutWidget
      v-for="(tournament, tournamentIndex) in recap.tournaments"
      :key="`tournament-${tournamentIndex}`"
      :title="tournament.name"
      wrap-title
      data-testid="recap-tournament"
    >
      <template #widget-content>
        <div
          v-if="tournament.game"
          class="text-caption text-medium-emphasis mb-2"
        >
          {{ tournament.game }}
        </div>
        <ul class="recap-list">
          <li
            v-for="place in places(tournament.podium)"
            :key="place.place"
            class="recap-row recap-place"
            data-testid="recap-place"
          >
            <VIcon :icon="mdiTrophy" :color="place.color" />
            <!-- the medal's colour alone is no place for a screen reader or a colour-blind eye -->
            <span class="recap-place__label" data-testid="recap-place-label">
              {{ $t('pages.recap.place', { place: place.place }) }}
            </span>
            <span class="recap-place__names">
              <span v-for="name in place.names" :key="name">{{ name }}</span>
            </span>
          </li>
        </ul>
      </template>
    </LayoutWidget>
    <LayoutWidget
      v-if="!recap.tournaments.length"
      :title="$t('pages.recap.tournaments')"
      wrap-title
    >
      <template #widget-content>
        <p class="text-medium-emphasis" data-testid="recap-tournaments-empty">
          {{ $t(texts.noTournaments) }}
        </p>
      </template>
    </LayoutWidget>

    <LayoutWidget
      v-for="(poll, pollIndex) in polls"
      :key="`poll-${pollIndex}`"
      :title="poll.question"
      wrap-title
      data-testid="recap-poll"
    >
      <template #widget-content>
        <ol class="recap-list">
          <li
            v-for="(option, index) in poll.options"
            :key="index"
            class="recap-row"
            :class="{ 'recap-poll__winner': option.isWinner }"
            data-testid="recap-poll-option"
          >
            <span>
              {{ option.label }}
              <template v-if="option.isWinner">
                <VIcon
                  :icon="mdiTrophy"
                  color="amber"
                  size="small"
                  data-testid="recap-poll-winner"
                />
                <span class="d-sr-only">
                  {{ $t('pages.recap.pollWinner') }}
                </span>
              </template>
            </span>
            <strong class="recap-count">
              {{
                $t('pages.recap.votes', { count: option.votes }, option.votes)
              }}
              <template v-if="poll.total">
                · {{ formatShare(option.votes, poll.total) }}
              </template>
            </strong>
          </li>
        </ol>
      </template>
    </LayoutWidget>
    <LayoutWidget
      v-if="!recap.polls.length"
      :title="$t('pages.recap.polls')"
      wrap-title
    >
      <template #widget-content>
        <p class="text-medium-emphasis" data-testid="recap-polls-empty">
          {{ $t(texts.noPolls) }}
        </p>
      </template>
    </LayoutWidget>

    <!-- a recap stored before the sponsors existed has none -->
    <LayoutWidget
      v-if="recap.sponsors?.length"
      :title="$t('pages.recap.sponsors')"
      wrap-title
      data-testid="recap-sponsors"
    >
      <template #widget-content>
        <ul class="recap-list">
          <li
            v-for="(sponsor, index) in recap.sponsors"
            :key="index"
            class="recap-row"
            data-testid="recap-sponsor"
          >
            <a
              v-if="sponsor.link"
              :href="sponsor.link"
              target="_blank"
              rel="noopener noreferrer"
            >
              {{ sponsor.name }}
            </a>
            <span v-else>{{ sponsor.name }}</span>
          </li>
        </ul>
      </template>
    </LayoutWidget>

    <!-- only the sponsors admins get the clicks, and a recap stored before they were counted has none -->
    <LayoutWidget
      v-if="recap.sponsorClicks"
      :title="$t('pages.recap.sponsorClicks')"
      wrap-title
      data-testid="recap-sponsor-clicks"
    >
      <template #widget-content>
        <ul class="recap-list">
          <li
            v-for="(sponsor, index) in recap.sponsorClicks"
            :key="index"
            class="recap-row"
            data-testid="recap-sponsor-click"
          >
            <span>{{ sponsor.name }}</span>
            <span class="text-medium-emphasis">{{ sponsor.clicks }}</span>
          </li>
        </ul>
      </template>
    </LayoutWidget>

    <!-- a recap stored before the fetches were counted has none, and a party nobody fetched from has an empty list -->
    <LayoutWidget
      v-if="recap.downloads?.length"
      :title="$t('pages.recap.topDownloads')"
      wrap-title
      data-testid="recap-downloads"
    >
      <template #widget-content>
        <ol class="recap-list">
          <li
            v-for="(download, index) in recap.downloads"
            :key="index"
            class="recap-row"
            data-testid="recap-download"
          >
            <span>{{ index + 1 }}. {{ download.name }}</span>
            <strong class="recap-count">
              {{
                $t(
                  'pages.recap.fetches',
                  { count: download.fetchCount },
                  download.fetchCount,
                )
              }}
            </strong>
          </li>
        </ol>
      </template>
    </LayoutWidget>

    <!-- only for the holders of the feedback list, and a recap stored before the ratings existed has none -->
    <LayoutWidget
      v-if="recap.ratings"
      :title="$t('pages.recap.ratings')"
      wrap-title
      data-testid="recap-ratings"
    >
      <template #widget-content>
        <RatingSummary :summary="recap.ratings" />
      </template>
    </LayoutWidget>

    <!-- the tables are wide, so the money gets a row of its own -->
    <LayoutWidget
      v-if="recap.money"
      :title="$t('pages.recap.money')"
      wrap-title
      class="recap-money"
      data-testid="recap-money"
    >
      <template #widget-content>
        <OrderReportView :report="recap.money" />
      </template>
    </LayoutWidget>
  </LayoutWidgetGrid>
</template>

<script lang="ts" setup>
import { mdiTrophy } from '@mdi/js'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import RatingSummary from '~/components/common/RatingSummary.vue'
import OrderReportView from '~/components/pages/admin/orders/OrderReportView.vue'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'

const props = withDefaults(
  defineProps<{
    recap: PartyRecap
    // The running party, whose recap is still growing, against an archived one that is over.
    isLive?: boolean
  }>(),
  { isLive: false },
)

// The running party is worded as still going on, an archived one as over, so neither says the other's "yet" or "were".
const texts = computed(() => {
  return props.isLive
    ? {
        topGames: 'pages.recap.topGamesLive',
        noGames: 'pages.recap.noGamesLive',
        noTournaments: 'pages.recap.noTournamentsLive',
        noPolls: 'pages.recap.noPollsLive',
        noOrders: 'pages.recap.noOrdersLive',
      }
    : {
        topGames: 'pages.recap.topGames',
        noGames: 'pages.recap.noGames',
        noTournaments: 'pages.recap.noTournaments',
        noPolls: 'pages.recap.noPolls',
        noOrders: 'pages.recap.noOrders',
      }
})

// The choices with the most votes first, a tie in the order of the poll, and the ones with the most votes marked as the
// winners, once anybody voted.
const polls = computed(() => {
  return props.recap.polls.map((poll) => {
    const total = poll.options.reduce((sum, option) => sum + option.votes, 0)
    const most = Math.max(0, ...poll.options.map((option) => option.votes))
    const options = poll.options
      .map((option) => ({
        ...option,
        isWinner: most > 0 && option.votes === most,
      }))
      .sort((a, b) => b.votes - a.votes)
    return { question: poll.question, total, options }
  })
})

const $i18n = useI18n()
// The share of all votes cast, not of the voters: a voter may pick several choices of a poll that allows it.
const formatShare = (votes: number, total: number) => {
  return new Intl.NumberFormat($i18n.locale.value, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(votes / total)
}

// A place past the third has no medal colour, the place's label names it anyway.
const PLACE_COLORS: Partial<Record<number, string>> = {
  1: 'amber',
  2: 'blue-grey-lighten-2',
  3: 'brown-lighten-1',
}

// Teams that tie share a place, so the medal follows the stored place: two first places both get gold, and the next
// team is third. The names of one place share a row.
const places = (podium: PartyRecap['tournaments'][number]['podium']) => {
  const rows = new Map<number, string[]>()
  for (const { place, name } of podium) {
    rows.set(place, [...(rows.get(place) ?? []), name])
  }
  return [...rows.entries()]
    .sort(([a], [b]) => a - b)
    .map(([place, names]) => ({ place, color: PLACE_COLORS[place], names }))
}
</script>

<style lang="scss" scoped>
.recap-list {
  list-style: none;
  padding: 0;
}

.recap-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 4px 0;
}

.recap-place {
  justify-content: flex-start;
  align-items: flex-start;
}

.recap-place__label {
  flex: 0 0 auto;
  min-width: 4.5em;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.recap-poll__winner {
  font-weight: 600;
}

.recap-count {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.recap-place__names {
  display: flex;
  flex-direction: column;
}

// as wide as the grid, whatever the number of columns
.recap-money {
  grid-column: 1 / -1;
}
</style>
