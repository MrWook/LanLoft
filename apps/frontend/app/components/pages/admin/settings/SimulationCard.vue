<template>
  <!-- The page keeps the tab once it showed, so the card also renders while the simulation is switched off: a run the
    setting switched off stays on it until its next tick ends it and can still be stopped, and then the card says why
    it can't be started again. -->
  <LayoutWidget
    :title="$t('pages.settings.simulation.header')"
    :enable-content-actions="user.isSuper"
    data-testid="settings-simulation"
  >
    <template #widget-content>
      <!-- what a run creates is seen by every visitor, which "changes party data" alone does not say -->
      <VAlert
        type="warning"
        variant="tonal"
        class="mb-4"
        data-testid="simulation-warning"
      >
        {{ $t('pages.settings.simulation.warning') }}
      </VAlert>
      <p>{{ $t('pages.settings.simulation.description') }}</p>
      <p class="mt-2">{{ $t('pages.settings.simulation.archiveHint') }}</p>
      <p v-if="!user.isSuper" class="mt-2" data-testid="simulation-super-only">
        {{ $t('pages.settings.simulation.superOnly') }}
      </p>
      <div class="mt-4">
        <div class="d-flex align-center flex-wrap ga-2">
          <VChip
            :color="status.running ? 'success' : undefined"
            :prepend-icon="status.running ? mdiPlay : mdiStop"
            size="small"
            label
            data-testid="simulation-state"
          >
            {{
              status.running
                ? $t('pages.settings.simulation.running')
                : $t('pages.settings.simulation.stoppedChip')
            }}
          </VChip>
          <span
            v-if="status.running && status.startedAt"
            data-testid="simulation-started-at"
          >
            {{
              $t('pages.settings.simulation.startedAt', {
                time: $d(new Date(status.startedAt), 'dateDayTime'),
              })
            }}
          </span>
        </div>
        <template v-if="status.running">
          <h3 class="text-subtitle-1 mt-4">
            {{ $t('pages.settings.simulation.actionsHeader') }}
          </h3>
          <!-- a run counts its first action only after its first tick, so a fresh run says so instead of an empty list -->
          <p
            v-if="countEntries.length === 0"
            class="text-medium-emphasis"
            data-testid="simulation-counts-empty"
          >
            {{ $t('pages.settings.simulation.noActionsYet') }}
          </p>
          <VTable v-else density="compact" data-testid="simulation-counts">
            <tbody>
              <tr v-for="[name, count] in countEntries" :key="name">
                <td>{{ actionLabel(name) }}:</td>
                <td class="text-end">{{ count }}</td>
              </tr>
            </tbody>
          </VTable>
          <p class="mt-2" data-testid="simulation-refused">
            {{ $t('pages.settings.simulation.refused') }}: {{ status.refused }}
          </p>
          <p data-testid="simulation-errors">
            {{ $t('pages.settings.simulation.errors') }}: {{ status.errors }}
          </p>
        </template>
        <p
          v-else-if="!status.available"
          class="mt-2"
          data-testid="simulation-switched-off"
        >
          {{ $t('pages.settings.simulation.switchedOff') }}
        </p>
        <p v-else class="mt-2" data-testid="simulation-stopped">
          {{ $t('pages.settings.simulation.stopped') }}
        </p>
        <!-- the card polls, so a status the failed polls left behind would look current without its age -->
        <p
          v-if="hasFailed"
          class="text-caption text-warning mt-2"
          data-testid="simulation-poll-failed"
        >
          {{
            lastUpdatedAt
              ? $t('pages.settings.simulation.pollFailed', {
                  time: $d(lastUpdatedAt, 'dateDayTime'),
                })
              : $t('pages.settings.simulation.pollFailedNever')
          }}
        </p>
        <p
          v-else-if="lastUpdatedAt"
          class="text-caption text-medium-emphasis mt-2"
          data-testid="simulation-last-updated"
        >
          {{
            $t('pages.settings.simulation.lastUpdated', {
              time: $d(lastUpdatedAt, 'dateDayTime'),
            })
          }}
        </p>
      </div>
    </template>
    <template #widget-content-action>
      <VSpacer />
      <!-- stopping is the safe action, so it is not dressed as a dangerous one -->
      <VBtn
        v-if="status.running"
        variant="tonal"
        :prepend-icon="mdiStop"
        :loading="isPending"
        :disabled="isPending"
        data-testid="simulation-stop"
        @click="stop"
      >
        {{ $t('pages.settings.simulation.stop') }}
      </VBtn>
      <VBtn
        v-else
        color="primary"
        :prepend-icon="mdiPlay"
        :loading="isPending"
        :disabled="isPending || !status.available"
        data-testid="simulation-start"
        @click="isStartConfirmOpen = true"
      >
        {{ $t('pages.settings.simulation.start') }}
      </VBtn>
      <!-- the dialog renders in an overlay, so its place in the card's actions doesn't show -->
      <DialogConfirm
        v-if="user.isSuper"
        v-model="isStartConfirmOpen"
        :data="null"
        :title="$t('pages.settings.simulation.startConfirmHeader')"
        :text="$t('pages.settings.simulation.startConfirmText')"
        :confirm-text="$t('pages.settings.simulation.start')"
        confirm-color="primary"
        @confirm="start"
      />
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { mdiPlay, mdiStop } from '@mdi/js'
import { useI18n } from 'vue-i18n'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import usePartySimulation from '~/composables/pages/admin/usePartySimulation'
import useUser from '~/composables/useUser'
import type { SimulationStatusPayload } from '@repo/shared/src/api/admin/simulation/simulation.schema'

// the status the page already has, so the card shows it before its own first poll arrives
const props = withDefaults(
  defineProps<{ initialStatus?: SimulationStatusPayload | null }>(),
  { initialStatus: null },
)

const $emit = defineEmits<{
  status: [status: SimulationStatusPayload]
}>()

const $i18n = useI18n()
const { status, isPending, hasFailed, lastUpdatedAt, start, stop } =
  usePartySimulation(props.initialStatus)
const { user } = useUser()

const isStartConfirmOpen = ref(false)

// The page shows the tab once there is something to show, so it follows every status the card gets.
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
