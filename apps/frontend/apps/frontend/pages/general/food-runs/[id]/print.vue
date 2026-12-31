<template>
  <!-- light on paper whatever theme the viewer picked -->
  <VApp theme="light">
    <main class="food-run-print">
      <template v-if="run">
        <div class="food-run-print__head">
          <h1
            class="text-h5 font-weight-bold"
            data-testid="food-run-print-title"
          >
            {{ run.title }}
          </h1>
          <VBtn
            :prepend-icon="mdiPrinter"
            color="primary"
            class="food-run-print__button"
            data-testid="food-run-print-button"
            @click="print"
          >
            {{ $t('pages.foodRuns.print.print') }}
          </VBtn>
        </div>
        <dl class="food-run-print__facts">
          <dt>{{ $t('pages.foodRuns.deadline') }}</dt>
          <dd data-testid="food-run-deadline">
            {{ $d(new Date(run.deadline), 'dateDayTime') }}
          </dd>
          <dt>{{ $t('pages.foodRuns.host') }}</dt>
          <dd data-testid="food-run-host">
            {{ run.host?.displayName ?? $t('pages.foodRuns.deletedHost') }}
          </dd>
        </dl>
        <FoodRunSummary :run="run" />
      </template>
      <p
        v-else-if="isLoaded"
        class="text-medium-emphasis"
        data-testid="food-run-not-found"
      >
        {{ $t('pages.foodRuns.detail.notFound') }}
      </p>
    </main>
  </VApp>
</template>

<script lang="ts" setup>
import { mdiPrinter } from '@mdi/js'
import FoodRunSummary from '~/components/pages/general/FoodRunSummary.vue'
import useFoodRuns from '~/composables/pages/general/useFoodRuns'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'

// The sheet for the courier carries no menu or header.
definePageMeta({ layout: false })

const $i18n = useI18n()
const $foodRuns = useFoodRuns()

const run = ref<GetFoodRunResponse | null>(null)
// Tells a run that does not exist from one that is still loading.
const isLoaded = ref(false)

// The run depends on the login, so the browser loads it.
onMounted(async () => {
  const id = String(useRoute().params.id)
  // An id that is no number names no run, so the page says so without asking the server.
  if (/^[1-9]\d*$/.test(id)) {
    run.value = await $foodRuns.get(Number(id))
  }
  isLoaded.value = true
})

useHead({
  title: computed(() => run.value?.title ?? $i18n.t('menu.general.foodRuns')),
})

// The print dialog opens on a click only: opening it on load would block a phone that only wanted to look.
const print = () => {
  window.print()
}
</script>

<style lang="scss" scoped>
.food-run-print {
  max-width: 800px;
  margin: 0 auto;
  padding: 24px 16px;
}

.food-run-print__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 16px;
}

.food-run-print__facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 16px;
  margin: 0 0 24px;

  dd {
    margin: 0;
  }
}

@media print {
  .food-run-print__button {
    display: none;
  }

  .food-run-print {
    padding: 0;
  }
}
</style>
