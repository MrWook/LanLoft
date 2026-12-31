<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.gameSearch.dialog.title')"
    @save="onSave"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <!-- the games of the catalog, a search for a game it doesn't know is refused -->
          <VAutocomplete
            v-model="model.gameName"
            name="gameName"
            :items="games"
            item-title="name"
            item-value="name"
            :label="$t('pages.gameSearch.dialog.game')"
            :loading="isLoadingGames"
            :rules="[ruleGame]"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.note"
            name="note"
            :label="$t('pages.gameSearch.dialog.note')"
            :hint="$t('pages.gameSearch.dialog.noteHint')"
            :counter="GAME_SEARCH_NOTE_MAX_LENGTH"
            :maxlength="GAME_SEARCH_NOTE_MAX_LENGTH"
            persistent-hint
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.maxPlayers"
            name="maxPlayers"
            type="number"
            :min="GAME_SEARCH_MIN_PLAYERS"
            :max="GAME_SEARCH_MAX_PLAYERS"
            :label="$t('pages.gameSearch.dialog.maxPlayers')"
            :hint="$t('pages.gameSearch.dialog.maxPlayersHint')"
            :rules="[ruleMaxPlayers]"
            persistent-hint
          />
        </VCol>
      </VRow>
      <p class="text-body-2 text-medium-emphasis">
        {{
          $t('pages.gameSearch.dialog.autoClose', {
            hours: GAME_SEARCH_OPEN_HOURS,
          })
        }}
      </p>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useGameSearch from '~/composables/pages/gaming/useGameSearch'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { type GameSearchGamesPayloadSchema } from '@repo/shared/src/api/gaming/gameSearch/gameSearchGames.schema'
import {
  GAME_SEARCH_DEFAULT_PLAYERS,
  GAME_SEARCH_MAX_PLAYERS,
  GAME_SEARCH_MIN_PLAYERS,
  GAME_SEARCH_NOTE_MAX_LENGTH,
  GAME_SEARCH_OPEN_HOURS,
} from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'

interface Props {
  modelValue: boolean
}

interface GameSearchForm {
  gameName: string | null
  note: string
  // the text of the number field
  maxPlayers: string
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  'created': []
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $gameSearch = useGameSearch()

const createEmptyForm = (): GameSearchForm => ({
  gameName: null,
  note: '',
  maxPlayers: String(GAME_SEARCH_DEFAULT_PLAYERS),
})
const model = ref<GameSearchForm>(createEmptyForm())

// The games are loaded once the dialog opens, not with every visit of the page. A failed load is tried again with the
// next opening.
const games = ref<GameSearchGamesPayloadSchema>([])
const isLoadingGames = ref(false)
watch(
  isDialogOpen,
  async (isOpen) => {
    if (!isOpen || games.value.length || isLoadingGames.value) {
      return
    }
    isLoadingGames.value = true
    games.value = (await $gameSearch.apiGames()) ?? []
    isLoadingGames.value = false
  },
  { immediate: true },
)

// Validation: the limits of the shared schema, so a value the backend refuses is refused here
const ruleGame = (value: string | null) =>
  value ? true : $i18n.t('form.validation.gameRequired')
const parseMaxPlayers = (value: string) =>
  /^\d+$/.test(value.trim()) ? Number(value) : null
const ruleMaxPlayers = (value: string) => {
  const maxPlayers = parseMaxPlayers(value)
  return maxPlayers !== null &&
    maxPlayers >= GAME_SEARCH_MIN_PLAYERS &&
    maxPlayers <= GAME_SEARCH_MAX_PLAYERS
    ? true
    : $i18n.t('pages.gameSearch.dialog.maxPlayersRange', {
        min: GAME_SEARCH_MIN_PLAYERS,
        max: GAME_SEARCH_MAX_PLAYERS,
      })
}

const onSave = async () => {
  const maxPlayers = parseMaxPlayers(model.value.maxPlayers)
  // the rules refuse both before, this keeps a bypassed validation from sending them
  if (!model.value.gameName || maxPlayers === null) {
    return
  }
  const response = await $gameSearch.apiCreate({
    gameName: model.value.gameName,
    // the backend counts the length of the untrimmed note, the field is limited to it
    note: model.value.note.trim(),
    maxPlayers,
  })
  if (response) {
    $emit('created')
    model.value = createEmptyForm()
    isDialogOpen.value = false
  }
}
</script>
