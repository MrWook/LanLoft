<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.games.dialog.header')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            :label="$t('pages.games.dialog.name')"
            autocomplete="new-text"
            :rules="[ruleRequire]"
            type="text"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import { ruleRequire } from '~/utils/formRules'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import useSettings from '~/composables/useSettings'
import { type ListGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/listGameInformation.schema'
import type { CreateGameInformationBodySchema } from '@repo/shared/src/api/gaming/gameInformation/createGameInformation.schema'

export interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: ListGameInformationPayloadSchema
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)

const $gameInformation = useGameInformation()
const { settings } = useSettings()

const isEdit = computed(() => {
  return Boolean(props.data)
})

const dialogClose = () => {
  isDialogOpen.value = false
}

const model = ref<CreateGameInformationBodySchema>({
  name: '',
})

const resetForm = () => {
  model.value = {
    name: '',
  }
}

// add
const onSave = async () => {
  const response = await $gameInformation.apiCreate({
    ...model.value,
    language: settings.value.config.language,
  })
  if (response) {
    $emit('save', {
      ...model.value,
      language: settings.value.config.language,
      id: response.id,
    })
    resetForm()
    dialogClose()
  }
}

// Edit
watch(
  () => props.data!,
  async (newModelData: ListGameInformationPayloadSchema) => {
    if (newModelData) {
      // For edit, we need to get the full game details to get the ID
      // Since we only have name and slug in the list, we'll need to handle this differently
      const gameDetails = await $gameInformation.apiDetail(
        newModelData.slug,
        settings.value.config.language,
      )
      if (gameDetails) {
        const newModel: CreateGameInformationBodySchema = {
          language: gameDetails.language,
          name: gameDetails.name,
        }
        model.value = newModel
      }
    } else {
      resetForm()
    }
  },
  { immediate: true },
)

const onEdit = async () => {
  // For edit, we need to get the game ID first
  if (props.data) {
    const gameDetails = await $gameInformation.apiDetail(
      props.data.slug,
      settings.value.config.language,
    )
    if (gameDetails) {
      const success = await $gameInformation.apiUpdate(
        gameDetails.id,
        model.value,
      )
      if (success) {
        $emit('edit', {
          ...model.value,
          id: gameDetails.id,
        })
        resetForm()
        dialogClose()
      }
    }
  }
}

const languages = computed(() => {
  return [
    { id: 'de', name: 'Deutsch' },
    { id: 'en', name: 'English' },
  ]
})
</script>
