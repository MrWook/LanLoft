<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.settings.customPanels.dialog.header')"
    :edit-title="$t('pages.settings.customPanels.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSubmit"
    @edit="onSubmit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.title"
            name="title"
            :label="$t('pages.settings.customPanels.dialog.title')"
            :counter="SCREEN_PANEL_TITLE_MAX_LENGTH"
            :maxlength="SCREEN_PANEL_TITLE_MAX_LENGTH"
            :rules="[ruleFilled]"
          />
        </VCol>
        <VCol cols="12">
          <!-- the editor of the FAQ, so a pasted image goes up the same way -->
          <FormTextArea
            v-model="model.markup"
            name="markup"
            :label="$t('pages.settings.customPanels.dialog.markup')"
            :counter="SCREEN_PANEL_MARKUP_MAX_LENGTH"
            :maxlength="SCREEN_PANEL_MARKUP_MAX_LENGTH"
            auto-grow
          />
        </VCol>
        <VCol cols="12">
          <VFileInput
            v-model="model.image"
            name="image"
            :label="$t('pages.settings.customPanels.dialog.image')"
            accept="image/png,image/jpeg,image/webp"
          />
        </VCol>
        <VCol v-if="data?.imageUrl" cols="12">
          <!-- a chosen image replaces the old one anyway -->
          <VCheckbox
            v-model="model.removeImage"
            name="removeImage"
            :label="$t('pages.settings.customPanels.dialog.removeImage')"
            :disabled="Boolean(model.image)"
            hide-details
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            v-model="model.showFrom"
            name="showFrom"
            type="datetime-local"
            :label="$t('pages.settings.customPanels.dialog.showFrom')"
            :hint="
              $t('pages.settings.customPanels.dialog.windowHint', { timeZone })
            "
            persistent-hint
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            ref="showUntilField"
            v-model="model.showUntil"
            name="showUntil"
            type="datetime-local"
            :label="$t('pages.settings.customPanels.dialog.showUntil')"
            :rules="[ruleWindow]"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import FormTextArea from '~/components/common/form/FormTextArea.vue'
import useScreenPanelsAdmin from '~/composables/pages/admin/useScreenPanelsAdmin'
import useTimeZone from '~/composables/useTimeZone'
import { fromDateTimeField, toDateTimeField } from '~/utils/wallClock'
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import {
  SCREEN_PANEL_MARKUP_MAX_LENGTH,
  SCREEN_PANEL_TITLE_MAX_LENGTH,
  type EditScreenPanelBody,
} from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'

interface Props {
  modelValue: boolean
  // null adds a panel
  data: ScreenPanelItem | null
}

interface ScreenPanelForm {
  title: string
  markup: string
  image: File | null
  removeImage: boolean
  // the value of a datetime-local field, a wall clock of the party's zone; empty leaves that side of the window open
  showFrom: string
  showUntil: string
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  'saved': []
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const { ruleFilled } = useFormRules()
const $panels = useScreenPanelsAdmin()
const { timeZone } = useTimeZone()

const isEdit = computed(() => {
  return Boolean(props.data)
})

// The fields take the wall clock of the party's zone, like every date the app shows, so an orga whose laptop runs in
// another zone still sets the window the hall sees.
const instantOf = (value: string) => fromDateTimeField(value, timeZone.value)
const toLocalInput = (value: string | null) =>
  value === null ? '' : toDateTimeField(new Date(value), timeZone.value)
const toIso = (value: string) =>
  value === '' ? null : instantOf(value).toISOString()

const createForm = (
  data: ScreenPanelItem | null | undefined,
): ScreenPanelForm => ({
  title: data?.title ?? '',
  markup: data?.markup ?? '',
  image: null,
  removeImage: false,
  showFrom: toLocalInput(data?.showFrom ?? null),
  showUntil: toLocalInput(data?.showUntil ?? null),
})
const model = ref<ScreenPanelForm>(createForm(props.data))

// The form shows the panel whenever the dialog opens, not what was left in it when it closed
useFillOnOpen(props, (data) => {
  model.value = createForm(data)
})
const isWindowValid = () => {
  const { showFrom, showUntil } = model.value
  return (
    showFrom === '' ||
    showUntil === '' ||
    instantOf(showFrom) <= instantOf(showUntil)
  )
}
const ruleWindow = () =>
  isWindowValid()
    ? true
    : $i18n.t('pages.settings.customPanels.dialog.windowInvalid')

// A field is validated when its own value changes, so an error under "Show until" would stay after "Show from" is
// moved before it, and a "Show from" moved past it would show none until the save.
const showUntilField = useTemplateRef<{ validate: () => Promise<string[]> }>(
  'showUntilField',
)
watch(
  () => model.value.showFrom,
  () => {
    if (model.value.showUntil) {
      void showUntilField.value?.validate()
    }
  },
)

// null for a form the rules refuse
const toBody = (): EditScreenPanelBody | null => {
  const title = model.value.title.trim()
  if (title === '' || !isWindowValid()) {
    return null
  }
  const markup = model.value.markup.trim()
  return {
    title,
    markup: markup === '' ? null : markup,
    showFrom: toIso(model.value.showFrom),
    showUntil: toIso(model.value.showUntil),
  }
}

const onSubmit = async () => {
  const body = toBody()
  // the rules refuse it before, this keeps a bypassed validation from sending it
  if (!body) {
    return
  }
  const response = await $panels.apiSave(body, props.data?.id)
  if (!response) {
    return
  }
  // The panel is saved whatever happens to its image, so the list shows it either way. The dialog closes, since saving
  // a new panel again would add it twice.
  const { image, removeImage } = model.value
  if (image) {
    await $panels.apiSetImage(response.id, image)
  } else if (removeImage) {
    await $panels.apiRemoveImage(response.id)
  }
  $emit('saved')
  isDialogOpen.value = false
}
</script>
