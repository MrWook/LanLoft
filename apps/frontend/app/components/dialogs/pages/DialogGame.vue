<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.games.dialog.header')"
    :edit-title="$t('pages.games.dialog.editHeader')"
    :is-edit="isEdit"
    :is-primary-disabled="detailsState !== 'ready'"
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
            :counter="GAME_INFORMATION_NAME_MAX_LENGTH"
            :maxlength="GAME_INFORMATION_NAME_MAX_LENGTH"
            autocomplete="new-text"
            :rules="[ruleRequire]"
            :loading="detailsState === 'loading'"
            :disabled="detailsState !== 'ready'"
            type="text"
          />
        </VCol>
        <VCol cols="12">
          <!-- only games known to eti have box art -->
          <VAutocomplete
            v-model="model.etiId"
            name="etiId"
            :items="gameOptions"
            item-title="name"
            item-value="etiId"
            :label="$t('pages.games.dialog.game')"
            :hint="$t('pages.games.dialog.gameHint')"
            :loading="isLoadingGames || detailsState === 'loading'"
            :disabled="detailsState !== 'ready'"
            persistent-hint
            clearable
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import useGames from '~/composables/admin/useGames'
import useSettings from '~/composables/useSettings'
import type { ListGameInformationPayloadEntrySchema } from '@repo/shared/src/api/gaming/gameInformation/listGameInformation.schema'
import {
  GAME_INFORMATION_NAME_MAX_LENGTH,
  type CreateGameInformationBodySchema,
} from '@repo/shared/src/api/gaming/gameInformation/createGameInformation.schema'
import type { ListGamesPayloadSchema } from '@repo/shared/src/api/admin/games/listGames.schema'

const { ruleRequire } = useFormRules()

export interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: ListGameInformationPayloadEntrySchema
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
  language: settings.value.config.language,
  etiId: null,
})

const resetForm = () => {
  model.value = {
    name: '',
    language: settings.value.config.language,
    etiId: null,
  }
}

// The games are loaded once the dialog opens, not with every game information page an admin visits
const $games = useGames()
const games = ref<ListGamesPayloadSchema>([])
const isLoadingGames = ref(false)
watch(
  isDialogOpen,
  async (isOpen) => {
    if (!isOpen || games.value.length || isLoadingGames.value) {
      return
    }
    isLoadingGames.value = true
    games.value = (await $games.apiList()) ?? []
    isLoadingGames.value = false
  },
  { immediate: true },
)
const gameOptions = computed(() => {
  return games.value.filter((game) => Boolean(game.etiId))
})

// add
const onSave = async () => {
  const response = await $gameInformation.apiCreate({
    ...model.value,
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

// Edit: the list knows only the name and slug, the dialog loads the rest. Until it arrived the form is disabled, so
// nothing is typed into a form that the answer would overwrite, and nothing empty is saved. Only the answer of the
// newest fill counts, since the dialog may open another game or "add" meanwhile. A failed load keeps it disabled:
// a save would write the empty form onto the game.
const detailsState = ref<'ready' | 'loading' | 'failed'>('ready')
let newestFill = 0
useFillOnOpen(props, async (newModelData) => {
  newestFill += 1
  const fill = newestFill
  // The fields of a game opened before never show, nor are saved, under this one's title.
  resetForm()
  if (!newModelData) {
    detailsState.value = 'ready'
    return
  }
  detailsState.value = 'loading'
  const gameDetails = await $gameInformation.apiDetail(
    newModelData.slug,
    settings.value.config.language,
  )
  if (fill !== newestFill) {
    return
  }
  if (!gameDetails) {
    detailsState.value = 'failed'
    return
  }
  detailsState.value = 'ready'
  model.value = {
    language: settings.value.config.language,
    name: gameDetails.name,
    etiId: gameDetails.etiId,
  }
})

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
</script>
