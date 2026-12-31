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
          <VBtn :disabled="!isDirty" @click="$editor.cancel()">
            {{ $t('form.cancel') }}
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

    <VCol v-if="isLoading" cols="12">
      <VProgressLinear indeterminate color="primary" />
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
      <VCol cols="12" md="6">
        <VTextField
          :model-value="draft.name"
          name="name"
          :label="$t('pages.seatingEditor.name')"
          :counter="SEATING_PLAN_NAME_MAX_LENGTH"
          :maxlength="SEATING_PLAN_NAME_MAX_LENGTH"
          :error-messages="
            draft.name.trim() ? [] : [$t('pages.seatingAdmin.dialog.required')]
          "
          @update:model-value="onRename"
        />
      </VCol>
      <VCol cols="12">
        <!-- tools on the left, the hall in the middle, the selection on the right -->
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
import { mdiArrowLeft } from '@mdi/js'
import { SEATING_PLAN_NAME_MAX_LENGTH } from '@repo/shared/src/api/general/seating/seatingTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import SeatingEditorCanvas from '~/components/pages/admin/seating/SeatingEditorCanvas.vue'
import SeatingEditorProperties from '~/components/pages/admin/seating/SeatingEditorProperties.vue'
import SeatingEditorTools from '~/components/pages/admin/seating/SeatingEditorTools.vue'
import useSeatingEditor from '~/composables/pages/admin/useSeatingEditor'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import type { DraftPlan } from '~/utils/seating/draft'
import { isSeatLabelTaken } from '~/utils/seating/editLayout'

const $i18n = useI18n()
useHead({
  title: $i18n.t('pages.seatingEditor.header'),
})

const $route = useRoute()
const $editor = useSeatingEditor(Number($route.params.id))
const { draft, selectedKeys, pendingRemovals, isDirty } = $editor

// Loaded in the browser: the draft lives in the editor's state, which the server doesn't hand over
const isLoading = ref(true)
onMounted(async () => {
  await $editor.load()
  isLoading.value = false
})
// someone sat down or left, the unsaved layout stays
useLiveUpdates(LiveUpdateTopic.SEATING, $editor.refreshOccupants)

const onChange = (plan: DraftPlan, keys?: string[]) => {
  $editor.apply(() => plan)
  if (keys) {
    selectedKeys.value = keys
  }
}

const onRename = (name: string) => {
  $editor.apply((plan) => ({ ...plan, name }))
}

// the server takes no empty name and no two chairs with one label
const isValid = computed(() => {
  const plan = draft.value
  if (!plan?.name.trim()) {
    return false
  }
  return plan.elements.every((element) =>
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
  gap: 16px;
  height: max(520px, calc(100dvh - 280px));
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
