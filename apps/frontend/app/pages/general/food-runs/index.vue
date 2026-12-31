<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="foodRuns"
        :allowed="$foodRuns.canHost.value"
        @add="isDialogOpen = true"
      />
    </VCol>

    <!-- a run that still takes orders or is on its way stays on top, the finished ones only show what was paid -->
    <template v-if="$foodRuns.runs.value.length">
      <VCol
        v-for="section in sections"
        :key="section.key"
        cols="12"
        :data-testid="`food-runs-section-${section.key}`"
      >
        <h2 class="food-runs-section-title">
          {{ $t(`pages.foodRuns.sections.${section.key}`) }}
        </h2>
        <LayoutWidgetGrid>
          <NuxtLink
            v-for="run in section.runs"
            :key="run.id"
            :to="`/general/food-runs/${run.id}`"
            class="food-run-link"
            data-testid="food-run-link"
          >
            <LayoutWidget
              :title="run.title"
              wrap-title
              data-testid="food-run-card"
            >
              <template #widget-header-action>
                <VChip
                  :color="foodRunStatusColors[run.status]"
                  size="small"
                  class="mr-4"
                  data-testid="food-run-status"
                >
                  {{ $t(`pages.foodRuns.statuses.${run.status}`) }}
                </VChip>
              </template>
              <template #widget-content>
                <dl class="food-run-facts">
                  <dt>{{ $t('pages.foodRuns.deadline') }}</dt>
                  <dd data-testid="food-run-deadline">
                    {{ $d(new Date(run.deadline), 'dateDayTime') }}
                    <span
                      v-if="
                        isFoodRunAcceptingLines(run, now) &&
                        formatTimeLeft(run.deadline, now, $t) !== null
                      "
                      class="text-medium-emphasis"
                      data-testid="food-run-countdown"
                    >
                      ({{
                        $t('pages.foodRuns.closesIn', {
                          time: formatTimeLeft(run.deadline, now, $t),
                        })
                      }})
                    </span>
                  </dd>
                  <dt>{{ $t('pages.foodRuns.host') }}</dt>
                  <dd data-testid="food-run-host">
                    {{
                      run.hostDisplayName ?? $t('pages.foodRuns.deletedHost')
                    }}
                  </dd>
                  <dt>{{ $t('pages.foodRuns.participants') }}</dt>
                  <dd data-testid="food-run-participants">
                    {{ run.participantCount }}
                  </dd>
                  <dt>{{ $t('pages.foodRuns.total') }}</dt>
                  <dd data-testid="food-run-total">
                    {{ $n(run.total / 100, 'currency') }}
                  </dd>
                  <!-- only for a run the viewer ordered from -->
                  <template v-if="run.ownShare > 0">
                    <dt>{{ $t('pages.foodRuns.ownShare') }}</dt>
                    <dd data-testid="food-run-own-share">
                      {{ $n(run.ownShare / 100, 'currency') }}
                      <span
                        v-if="ownPaymentState(run)"
                        class="text-medium-emphasis"
                        data-testid="food-run-own-payment"
                      >
                        ({{
                          $t(
                            `pages.foodRuns.ownPayment.${ownPaymentState(run)}`,
                          )
                        }})
                      </span>
                    </dd>
                  </template>
                </dl>
              </template>
            </LayoutWidget>
          </NuxtLink>
        </LayoutWidgetGrid>
      </VCol>
    </template>

    <VCol v-else-if="$foodRuns.isLoadFailed.value" cols="12">
      <LoadFailed :on-retry="$foodRuns.refresh" />
    </VCol>

    <VCol v-else-if="$foodRuns.isLoaded.value" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center" data-testid="food-runs-empty">
            <VIcon
              :icon="mdiPizza"
              size="64"
              color="grey-lighten-1"
              class="mb-4"
            />
            <div class="text-h6 text-grey-lighten-1">
              {{ $t('pages.foodRuns.noRuns') }}
            </div>
          </div>
        </template>
      </LayoutWidget>
    </VCol>

    <DialogFoodRun
      v-if="$foodRuns.canHost.value"
      v-model="isDialogOpen"
      @save="$foodRuns.refresh"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiPizza } from '@mdi/js'
import LoadFailed from '~/components/common/LoadFailed.vue'
import DialogFoodRun from '~/components/dialogs/pages/DialogFoodRun.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import useFoodRuns from '~/composables/pages/general/useFoodRuns'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import { foodRunPaymentState } from '~/utils/foodRunPaymentState'
import foodRunStatusColors from '~/utils/foodRunStatusColors'
import formatTimeLeft from '~/utils/formatTimeLeft'
import pollInterval from '~/utils/pollInterval'
import {
  FoodRunStatus,
  isFoodRunAcceptingLines,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import type { ListFoodRunsEntry } from '@repo/shared/src/api/general/foodRuns/listFoodRuns.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.party.foodRuns')),
})

const $foodRuns = useFoodRuns()

// The list sits behind the login, so the browser loads it and the server renders no list.
onMounted($foodRuns.refresh)
useLiveUpdates([LiveUpdateTopic.FOOD_RUNS], $foodRuns.refresh)

const isDialogOpen = ref(false)

// The deadline passes without a push, so the countdowns follow a clock.
const now = useNow({
  scheduler: (callback) => useIntervalFn(callback, pollInterval),
})

// The list tells whether one's own share is settled, so nobody has to open every run to find a cash debt.
const ownPaymentState = (run: Readonly<ListFoodRunsEntry>) =>
  run.ownPayment
    ? foodRunPaymentState({
        status: run.status,
        isHost: run.isHost,
        ...run.ownPayment,
      })
    : null

const FINISHED_STATUSES = new Set([
  FoodRunStatus.DELIVERED,
  FoodRunStatus.CANCELED,
])
const sections = computed(() =>
  [
    {
      key: 'running',
      runs: $foodRuns.runs.value.filter(
        (run) => !FINISHED_STATUSES.has(run.status),
      ),
    },
    {
      key: 'finished',
      runs: $foodRuns.runs.value.filter((run) =>
        FINISHED_STATUSES.has(run.status),
      ),
    },
  ].filter((section) => section.runs.length > 0),
)
</script>

<style lang="scss" scoped>
.food-runs-section-title {
  margin-bottom: 12px;
  font-size: 1.125rem;
  font-weight: 500;
}

.food-run-link {
  color: inherit;
  text-decoration: none;
}

.food-run-facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 16px;
  margin: 0;

  dt {
    color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
}
</style>
