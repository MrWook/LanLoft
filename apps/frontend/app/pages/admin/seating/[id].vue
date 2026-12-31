<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="seatingEditor">
        <template #prepend>
          <VBtn
            :icon="mdiArrowLeft"
            to="/admin/seating"
            :aria-label="$t('back')"
          />
        </template>
        <template v-if="draft" #actions>
          <VBtn
            :icon="mdiUndo"
            variant="text"
            :disabled="!canUndo"
            :aria-label="undoLabel"
            :title="undoLabel"
            data-testid="seating-editor-undo"
            @click="$editor.undo()"
          />
          <VBtn
            :icon="mdiRedo"
            variant="text"
            :disabled="!canRedo"
            :aria-label="redoLabel"
            :title="redoLabel"
            data-testid="seating-editor-redo"
            @click="$editor.redo()"
          />
          <!-- one step of the history, so an undo brings the changes back -->
          <VBtn
            :disabled="!isDirty"
            data-testid="seating-editor-discard"
            @click="$editor.discard()"
          >
            {{ $t('pages.seatingEditor.discard') }}
          </VBtn>
          <VBtn
            color="primary"
            variant="flat"
            :disabled="!canSave"
            :loading="isSaving"
            @click="onSave"
          >
            {{ $t('form.save') }}
          </VBtn>
        </template>
      </LayoutWidgetPageHeader>
    </VCol>

    <VCol v-if="loadState === 'loading'" cols="12">
      <VProgressLinear indeterminate color="primary" />
    </VCol>

    <VCol v-else-if="loadState === 'failed'" cols="12">
      <LoadFailed :on-retry="onRetry" />
    </VCol>

    <VCol v-else-if="!draft" cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center text-h6 text-grey-lighten-1">
            {{ $t('pages.seatingEditor.notFound') }}
          </div>
        </template>
      </LayoutWidget>
    </VCol>

    <template v-else>
      <VCol v-if="isStale" cols="12">
        <VAlert
          type="warning"
          variant="tonal"
          data-testid="seating-editor-stale"
        >
          {{ $t('pages.seatingEditor.stale.text') }}
          <template #append>
            <VBtn variant="text" @click="$editor.discard()">
              {{ $t('pages.seatingEditor.stale.loadStored') }}
            </VBtn>
          </template>
        </VAlert>
      </VCol>
      <VCol cols="12" md="6">
        <VTextField
          :model-value="draft.name"
          name="name"
          :label="$t('pages.seatingEditor.name')"
          :counter="SEATING_PLAN_NAME_MAX_LENGTH"
          :maxlength="SEATING_PLAN_NAME_MAX_LENGTH"
          :error-messages="
            draft.name.trim() ? [] : [$t('form.validation.required')]
          "
          @update:model-value="onRename"
        />
      </VCol>
      <VCol cols="12">
        <!-- tools on the left, the hall in the middle, the selection on the right; on a tablet the hall on top -->
        <div class="seating-editor">
          <SeatingEditorTools :plan="draft" @change="onChange" />
          <VCard class="seating-editor__canvas" variant="flat">
            <SeatingEditorCanvas
              :plan="draft"
              :selected-keys="selectedKeys"
              @select="$editor.select"
              @clear-selection="selectedKeys = []"
              @change="onChange"
            />
          </VCard>
          <SeatingEditorProperties
            :plan="draft"
            :selected-keys="selectedKeys"
            @change="onChange"
          />
        </div>
      </VCol>
    </template>

    <DialogConfirm
      v-model="isRemovalsDialogOpen"
      :data="null"
      :title="$t('pages.seatingEditor.removalsDialog.header')"
      :text="$t('pages.seatingEditor.removalsDialog.text')"
      :confirm-text="$t('pages.seatingEditor.removalsDialog.confirm')"
      @confirm="onConfirmRemovals"
    >
      <ul class="seating-editor__removals" data-testid="seating-removals">
        <li v-for="removal in pendingRemovals" :key="removal.seatId">
          {{ removal.username }} · {{ removal.label }}
        </li>
      </ul>
    </DialogConfirm>
  </VRow>
</template>

<script lang="ts" setup>
import { mdiArrowLeft, mdiRedo, mdiUndo } from '@mdi/js'
import { SEATING_PLAN_NAME_MAX_LENGTH } from '@repo/shared/src/api/general/seating/seatingTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import LoadFailed from '~/components/common/LoadFailed.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import SeatingEditorCanvas from '~/components/pages/admin/seating/SeatingEditorCanvas.vue'
import SeatingEditorProperties from '~/components/pages/admin/seating/SeatingEditorProperties.vue'
import SeatingEditorTools from '~/components/pages/admin/seating/SeatingEditorTools.vue'
import useSeatingEditor from '~/composables/pages/admin/useSeatingEditor'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import type { DraftPlan } from '~/utils/seating/draft'
import { isElementInHall, isSeatLabelTaken } from '~/utils/seating/editLayout'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('pages.seatingEditor.header')),
})

const $route = useRoute()
const $editor = useSeatingEditor(Number($route.params.id))
const {
  draft,
  loadState,
  isStale,
  selectedKeys,
  pendingRemovals,
  isDirty,
  canUndo,
  canRedo,
} = $editor

// Loaded in the browser: the draft lives in the editor's state, which the server doesn't hand over
onMounted($editor.load)
// The failed state stays on screen until the answer arrives, so the retry button keeps the focus
const onRetry = $editor.load

// A Mac names the shortcuts with ⌘, known only in the browser, so the server renders the default
const isMac = ref(false)
onMounted(() => {
  isMac.value = /Mac|iPhone|iPad/.test(navigator.userAgent)
})
const undoLabel = computed(() =>
  $i18n.t(
    isMac.value ? 'pages.seatingEditor.undoMac' : 'pages.seatingEditor.undo',
  ),
)
const redoLabel = computed(() =>
  $i18n.t(
    isMac.value ? 'pages.seatingEditor.redoMac' : 'pages.seatingEditor.redo',
  ),
)
// someone sat down or left, the unsaved layout stays
useLiveUpdates(LiveUpdateTopic.SEATING, $editor.refreshOccupants)

const onChange = (plan: DraftPlan, keys?: string[], mergeKey?: string) => {
  $editor.apply(() => plan, mergeKey)
  if (keys) {
    selectedKeys.value = keys
  }
}

const onRename = (name: string) => {
  $editor.apply((plan) => ({ ...plan, name }), 'name')
}

// the server takes no empty name, no two chairs with one label and no element outside the hall
const isValid = computed(() => {
  const plan = draft.value
  if (!plan?.name.trim()) {
    return false
  }
  return plan.elements.every(
    (element) =>
      isElementInHall(plan, element) &&
      element.seats.every(
        (seat) =>
          seat.label.trim() && !isSeatLabelTaken(plan, seat.label, seat.key),
      ),
  )
})

const isSaving = ref(false)
const canSave = computed(
  () => isDirty.value && isValid.value && !isSaving.value,
)

// Saving away taken chairs asks first, and again when someone else sat down on one of them meanwhile
const isRemovalsDialogOpen = ref(false)
const save = async (request: () => Promise<'saved' | 'confirm' | 'failed'>) => {
  isSaving.value = true
  const result = await request()
  isSaving.value = false
  if (result === 'confirm') {
    isRemovalsDialogOpen.value = true
  }
}
const onSave = () => save($editor.save)
const onConfirmRemovals = () => save($editor.confirmAndSave)

// Leaving with unsaved changes asks first, also when the browser tab closes
onBeforeRouteLeave(
  () =>
    !isDirty.value ||
    window.confirm($i18n.t('pages.seatingEditor.leaveConfirm')),
)
// Ctrl+Z and Ctrl+Shift+Z or Ctrl+Y (Cmd on a Mac), but not in a text field, which undoes its own typing
useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null
  if (
    !(event.ctrlKey || event.metaKey) ||
    event.altKey ||
    target?.closest('input, textarea, [contenteditable="true"]')
  ) {
    return
  }
  const key = event.key.toLowerCase()
  if (key === 'z' && !event.shiftKey) {
    event.preventDefault()
    $editor.undo()
  } else if ((key === 'z' && event.shiftKey) || key === 'y') {
    event.preventDefault()
    $editor.redo()
  }
})
useEventListener(window, 'beforeunload', (event: BeforeUnloadEvent) => {
  if (isDirty.value) {
    event.preventDefault()
  }
})
</script>

<style lang="scss" scoped>
.seating-editor {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr) 300px;
  grid-template-areas: 'tools canvas properties';
  gap: 16px;
  height: max(520px, calc(100dvh - 280px));
}

.seating-editor > :nth-child(1) {
  grid-area: tools;
}

.seating-editor > :nth-child(2) {
  grid-area: canvas;
}

.seating-editor > :nth-child(3) {
  grid-area: properties;
}

// Next to the sidebar a tablet has no room for three columns: the hall takes the width, the panels go below it and
// grow with their content
@media (max-width: 1279.98px) {
  .seating-editor {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-rows: max(420px, 60dvh) auto;
    grid-template-areas:
      'canvas canvas'
      'tools properties';
    height: auto;
  }
}

@media (max-width: 699.98px) {
  .seating-editor {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: max(360px, 60dvh) auto auto;
    grid-template-areas: 'canvas' 'properties' 'tools';
  }
}

.seating-editor__canvas {
  height: 100%;
  overflow: hidden;
}

.seating-editor__removals {
  margin-top: 8px;
  padding-left: 20px;
}
</style>
