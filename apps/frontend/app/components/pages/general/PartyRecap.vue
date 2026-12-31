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

    <LayoutWidget :title="$t('pages.recap.topGames')" wrap-title>
      <template #widget-content>
        <ol v-if="recap.topGames.length" class="recap-list">
          <li
            v-for="(game, index) in recap.topGames"
            :key="index"
            class="recap-row"
            data-testid="recap-game"
          >
            <span>{{ index + 1 }}. {{ game.name }}</span>
            <strong>{{ game.players }}</strong>
          </li>
        </ol>
        <p v-else class="text-medium-emphasis" data-testid="recap-games-empty">
          {{ $t('pages.recap.noGames') }}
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
          <ul class="recap-list mt-2">
            <li
              v-for="(item, index) in recap.orders.topItems"
              :key="index"
              class="recap-row"
            >
              <span>{{ item.name }}</span>
              <strong>{{ item.amount }}</strong>
            </li>
          </ul>
        </div>
        <p v-else class="text-medium-emphasis" data-testid="recap-orders-empty">
          {{ $t('pages.recap.noOrders') }}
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
          {{ $t('pages.recap.noTournaments') }}
        </p>
      </template>
    </LayoutWidget>

    <LayoutWidget
      v-for="(poll, pollIndex) in recap.polls"
      :key="`poll-${pollIndex}`"
      :title="poll.question"
      wrap-title
      data-testid="recap-poll"
    >
      <template #widget-content>
        <ul class="recap-list">
          <li
            v-for="(option, index) in poll.options"
            :key="index"
            class="recap-row"
          >
            <span>{{ option.label }}</span>
            <strong>{{ option.votes }}</strong>
          </li>
        </ul>
      </template>
    </LayoutWidget>
    <LayoutWidget
      v-if="!recap.polls.length"
      :title="$t('pages.recap.polls')"
      wrap-title
    >
      <template #widget-content>
        <p class="text-medium-emphasis" data-testid="recap-polls-empty">
          {{ $t('pages.recap.noPolls') }}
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
import OrderReportView from '~/components/pages/admin/orders/OrderReportView.vue'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'

defineProps<{ recap: PartyRecap }>()

const PLACE_COLORS: Record<number, string> = {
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

.recap-place__names {
  display: flex;
  flex-direction: column;
}

// as wide as the grid, whatever the number of columns
.recap-money {
  grid-column: 1 / -1;
}
</style>
