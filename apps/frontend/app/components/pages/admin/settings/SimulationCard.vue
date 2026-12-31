<template>
  <!-- a run the setting switched off stays on the card until its next tick ends it, so it can still be stopped -->
  <LayoutWidget
    v-if="status.available || status.running"
    :title="$t('pages.settings.simulation.header')"
    :enable-content-actions="user.isSuper"
    data-testid="settings-simulation"
  >
    <template #widget-content>
      <p>{{ $t('pages.settings.simulation.description') }}</p>
      <p class="mt-2">{{ $t('pages.settings.simulation.archiveHint') }}</p>
      <p v-if="!user.isSuper" class="mt-2" data-testid="simulation-super-only">
        {{ $t('pages.settings.simulation.superOnly') }}
      </p>
      <div class="mt-4">
        <template v-if="status.running">
          <p v-if="status.startedAt" data-testid="simulation-started-at">
            {{
              $t('pages.settings.simulation.startedAt', {
                time: $d(new Date(status.startedAt), 'dateDayTime'),
              })
            }}
          </p>
          <ul class="mt-2" data-testid="simulation-counts">
            <li v-for="[name, count] in countEntries" :key="name">
              {{ actionLabel(name) }}: {{ count }}
            </li>
          </ul>
          <p class="mt-2" data-testid="simulation-refused">
            {{ $t('pages.settings.simulation.refused') }}: {{ status.refused }}
          </p>
          <p data-testid="simulation-errors">
            {{ $t('pages.settings.simulation.errors') }}: {{ status.errors }}
          </p>
        </template>
        <p v-else>{{ $t('pages.settings.simulation.stopped') }}</p>
      </div>
    </template>
    <template #widget-content-action>
      <VSpacer />
      <VBtn
        v-if="status.running"
        color="error"
        :prepend-icon="mdiStop"
        :loading="isPending"
        :disabled="isPending"
        @click="stop"
      >
        {{ $t('pages.settings.simulation.stop') }}
      </VBtn>
      <VBtn
        v-else
        color="primary"
        :prepend-icon="mdiPlay"
        :loading="isPending"
        :disabled="isPending"
        @click="start"
      >
        {{ $t('pages.settings.simulation.start') }}
      </VBtn>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { mdiPlay, mdiStop } from '@mdi/js'
import { useI18n } from 'vue-i18n'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import usePartySimulation from '~/composables/pages/admin/usePartySimulation'
import useUser from '~/composables/useUser'
import type { SimulationStatusPayload } from '@repo/shared/src/api/admin/simulation/simulation.schema'

const $emit = defineEmits<{
  status: [status: SimulationStatusPayload]
}>()

const $i18n = useI18n()
const { status, isPending, start, stop } = usePartySimulation()
const { user } = useUser()

// The page shows the tab of the card only while there is something to show, so it follows every status the card gets,
// e.g. a run that ended after the simulation was switched off.
watch(status, (current) => {
  $emit('status', current)
})

const countEntries = computed(() => Object.entries(status.value.counts))

// an action the labels do not know yet shows under its key
const actionLabel = (name: string) => {
  const path = `pages.settings.simulation.actions.${name}`
  return $i18n.te(path) ? $i18n.t(path) : name
}
</script>
