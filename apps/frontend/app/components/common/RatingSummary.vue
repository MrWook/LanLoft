<template>
  <p v-if="!hasRatings" class="text-medium-emphasis" data-testid="rating-empty">
    {{ $t('pages.feedback.noRatings') }}
  </p>
  <ul v-else class="rating-summary">
    <li
      v-for="scale in FEEDBACK_SCALES"
      :key="scale"
      class="rating-summary__row"
      :data-testid="`rating-summary-${scale}`"
    >
      <span class="rating-summary__scale">
        {{ $t(`feedback.scales.${scale}`) }}
      </span>
      <template v-if="summary[scale].average !== null">
        <VRating
          :model-value="summary[scale].average"
          :aria-label="
            $t('pages.feedback.average', {
              average: formatAverage(summary[scale].average),
            })
          "
          half-increments
          readonly
          density="compact"
          size="small"
          color="amber"
        />
        <strong>{{ formatAverage(summary[scale].average) }}</strong>
      </template>
      <span class="text-medium-emphasis rating-summary__count">
        {{
          $t(
            'pages.feedback.count',
            { count: summary[scale].count },
            summary[scale].count,
          )
        }}
      </span>
    </li>
  </ul>
</template>

<script lang="ts" setup>
import {
  FEEDBACK_SCALES,
  type FeedbackScale,
} from '@repo/shared/src/api/admin/feedback/createFeedback.schema'

const props = defineProps<{
  summary: Readonly<
    Record<FeedbackScale, { average: number | null; count: number }>
  >
}>()

const { n } = useI18n()

// the decimal separator follows the locale
const formatAverage = (average: number) =>
  n(average, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// a party with feedback but no ratings has nothing to average
const hasRatings = computed(() =>
  FEEDBACK_SCALES.some((scale) => props.summary[scale].count > 0),
)
</script>

<style lang="scss" scoped>
.rating-summary {
  list-style: none;
  padding: 0;
}

.rating-summary__row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 4px 0;
}

.rating-summary__scale {
  flex: 0 0 8em;
}

.rating-summary__count {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
