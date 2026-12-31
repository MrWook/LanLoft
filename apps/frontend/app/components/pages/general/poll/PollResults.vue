<template>
  <div class="poll-results" data-testid="poll-results">
    <!-- the pie divides by the total, without votes there is nothing to divide -->
    <p
      v-if="total === 0"
      class="text-medium-emphasis"
      data-testid="poll-results-empty"
    >
      {{ $t('pages.poll.noVotes') }}
    </p>
    <!-- hide-slice leaves the middle empty for the total, instead of half transparent copies of the slices -->
    <VPie
      v-else
      :items="items"
      :palette="pollPalette"
      :legend="{ position: 'bottom' }"
      :size="180"
      :inner-cut="62"
      :gap="items.length > 1 ? 1 : 0"
      :hover-scale="0"
      hide-slice
      item-key="id"
      item-value="votes"
      item-title="name"
      class="poll-results__pie"
      data-testid="poll-results-chart"
    >
      <template #center>
        <div class="poll-results__total" data-testid="poll-results-total">
          <span class="text-h5">{{ total }}</span>
          <span class="text-caption text-medium-emphasis">
            {{ $t('pages.poll.votes') }}
          </span>
        </div>
      </template>
      <!-- a list of its own instead of the chips, which would hide a slice when clicked -->
      <template #legend="{ items: legendItems }">
        <ul class="poll-results__legend" data-testid="poll-results-legend">
          <li
            v-for="item in legendItems"
            :key="String(item.key)"
            class="poll-results__entry"
            data-testid="poll-result"
          >
            <span
              class="poll-results__swatch"
              :style="{ backgroundColor: item.color }"
            />
            <span class="poll-results__name" data-testid="poll-result-name">
              {{ item.title }}
              <template v-if="isOwnVote(item.key)">
                <VIcon
                  :icon="mdiCheckCircle"
                  color="primary"
                  size="small"
                  data-testid="poll-result-own-vote"
                />
                <span class="d-sr-only">{{ $t('pages.poll.ownVote') }}</span>
              </template>
            </span>
            <span
              class="poll-results__count text-medium-emphasis"
              data-testid="poll-result-count"
            >
              {{ item.value }} · {{ formatShare(item.value) }}
            </span>
          </li>
        </ul>
      </template>
    </VPie>
  </div>
</template>

<script lang="ts" setup>
import { mdiCheckCircle } from '@mdi/js'
import { VPie } from 'vuetify/components/VPie'
import type { PollItemEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'
import pollPalette from './pollPalette'

interface Props {
  items: PollItemEntry[]
  // the items the user voted for, marked in the legend
  ownVotes?: number[]
}

const props = withDefaults(defineProps<Props>(), {
  ownVotes: () => [],
})

const total = computed(() => {
  return props.items.reduce((sum, item) => sum + (item.votes ?? 0), 0)
})

const isOwnVote = (key: PropertyKey) => {
  return props.ownVotes.includes(key as number)
}

const $i18n = useI18n()
// the share of all votes, of a multiple choice poll that is more than one per voter
const formatShare = (votes: number) => {
  return new Intl.NumberFormat($i18n.locale.value, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(votes / total.value)
}
</script>

<style lang="scss" scoped>
.poll-results__pie {
  // the legend as wide as the card instead of the pie, the pie centered above it
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;

  :deep(.v-pie__legend) {
    justify-self: stretch;
  }
}

.poll-results__total {
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.2;
}

.poll-results__legend {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.poll-results__entry {
  display: flex;
  align-items: center;
  gap: 8px;
}

.poll-results__swatch {
  flex: 0 0 auto;
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.poll-results__name {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.poll-results__count {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
}
</style>
