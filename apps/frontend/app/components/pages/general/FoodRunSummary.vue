<template>
  <div class="food-run-summary">
    <section>
      <h2 class="text-subtitle-1 font-weight-bold mb-2">
        {{ $t('pages.foodRuns.summary.itemTotals') }}
      </h2>
      <p
        v-if="!run.itemTotals.length"
        class="text-medium-emphasis"
        data-testid="food-run-summary-empty"
      >
        {{ $t('pages.foodRuns.summary.noLines') }}
      </p>
      <ul class="food-run-summary__list">
        <li
          v-for="item in run.itemTotals"
          :key="item.menuItemId"
          data-testid="food-run-item-total"
        >
          <span class="font-weight-bold">{{ item.quantity }} ×</span>
          {{ item.name }}
          <ul v-if="item.notes.length" class="food-run-summary__notes">
            <li
              v-for="(note, index) in item.notes"
              :key="index"
              data-testid="food-run-item-note"
            >
              {{ note }}
            </li>
          </ul>
        </li>
      </ul>
    </section>

    <section v-if="run.people.length">
      <h2 class="text-subtitle-1 font-weight-bold mb-2">
        {{ $t('pages.foodRuns.summary.people') }}
      </h2>
      <!-- in the order of the server, which sorts by name, so the courier finds a person quickly -->
      <div
        v-for="row in rows"
        :key="row.person.userId"
        class="food-run-summary__person"
        data-testid="food-run-person"
      >
        <div class="food-run-summary__person-head">
          <span class="font-weight-bold" data-testid="food-run-person-name">
            {{ row.person.displayName }}
          </span>
          <span data-testid="food-run-person-share">
            {{ $n(row.person.share / 100, 'currency') }}
          </span>
        </div>
        <ul class="food-run-summary__list">
          <li
            v-for="line in row.person.lines"
            :key="line.id"
            data-testid="food-run-person-line"
          >
            {{ line.quantity }} × {{ line.name }}
            <span v-if="line.note" class="text-medium-emphasis">
              – {{ line.note }}
            </span>
          </li>
        </ul>
        <div class="food-run-summary__payment">
          <span
            class="text-medium-emphasis"
            data-testid="food-run-person-payment"
          >
            {{
              row.state ? $t(`pages.foodRuns.summary.payment.${row.state}`) : ''
            }}
          </span>
          <VBtn
            v-if="canMarkPaid && isCash(row.state)"
            size="small"
            variant="tonal"
            class="food-run-summary__mark-paid"
            data-testid="food-run-mark-paid"
            @click="$emit('paid', row.person, row.state === 'cashOpen')"
          >
            {{
              $t(
                row.state === 'cashOpen'
                  ? 'pages.foodRuns.summary.markPaid'
                  : 'pages.foodRuns.summary.markUnpaid',
              )
            }}
          </VBtn>
        </div>
      </div>
    </section>

    <div class="food-run-summary__total" data-testid="food-run-summary-total">
      <span>{{ $t('pages.foodRuns.summary.total') }}</span>
      <span class="font-weight-bold">
        {{ $n(run.total / 100, 'currency') }}
      </span>
    </div>
  </div>
</template>

<script lang="ts" setup>
import type {
  FoodRunPerson,
  GetFoodRunResponse,
} from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import {
  type FoodRunPaymentState,
  foodRunPaymentState,
} from '~/utils/foodRunPaymentState'

interface Props {
  run: GetFoodRunResponse
  // The page offers the host to mark cash paid, the printed sheet for the courier does not.
  canMarkPaid?: boolean
}

const props = withDefaults(defineProps<Props>(), { canMarkPaid: false })
defineEmits<{ paid: [person: FoodRunPerson, paid: boolean] }>()

const paymentStateOf = (person: FoodRunPerson) =>
  foodRunPaymentState({
    status: props.run.status,
    isHost: person.userId === props.run.host?.id,
    payment: person.payment,
    chargedAmount: person.chargedAmount,
    paidAt: person.paidAt,
  })

const isCash = (state: FoodRunPaymentState | null) =>
  state === 'cashOpen' || state === 'cashPaid'

const rows = computed(() =>
  props.run.people.map((person) => ({
    person,
    state: paymentStateOf(person),
  })),
)
</script>

<style lang="scss" scoped>
.food-run-summary {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.food-run-summary__list {
  margin: 0;
  padding-left: 20px;
}

.food-run-summary__notes {
  padding-left: 20px;
  font-style: italic;
}

.food-run-summary__person {
  padding: 8px 0;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  break-inside: avoid;
}

.food-run-summary__person-head,
.food-run-summary__payment,
.food-run-summary__total {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.food-run-summary__total {
  font-size: 1.1rem;
}
</style>
