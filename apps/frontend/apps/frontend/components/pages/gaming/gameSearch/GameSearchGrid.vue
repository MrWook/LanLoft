<template>
  <div>
    <LayoutWidgetGrid>
      <GameSearchCard
        v-for="search in searches"
        :key="search.id"
        :search="search"
        :actions="actionsOf(search)"
        @action="(action) => onAction(search, action)"
      />
    </LayoutWidgetGrid>
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :title="confirmLabel"
      :text="confirmText"
      :confirm-text="confirmLabel"
      @confirm="onConfirm"
    />
  </div>
</template>

<script lang="ts" setup>
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import GameSearchCard from '~/components/pages/gaming/gameSearch/GameSearchCard.vue'
import useGameSearch from '~/composables/pages/gaming/useGameSearch'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useUser from '~/composables/useUser'
import gameSearchActions, {
  type GameSearchAction,
} from '~/utils/gameSearchActions'
import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'

interface Props {
  searches: GameSearchEntry[]
}

defineProps<Props>()
const $emit = defineEmits<{
  changed: []
}>()

const $i18n = useI18n()
const $gameSearch = useGameSearch()
const { user } = useUser()

const actionsOf = (search: GameSearchEntry) =>
  gameSearchActions(search, {
    userId: user.value.userId,
    canJoin: $gameSearch.isAllowedToJoin.value,
    canUpdateStatus: $gameSearch.isAllowedToUpdateStatus.value,
    canRemove: $gameSearch.isAllowedToRemove.value,
  })

// A second click while a call is on its way would send the same change again, which the backend refuses with an error
// after the success of the first
const isBusy = ref(false)

// Reports a change after every call, a refused one too: a join that came too late means the search filled up meanwhile,
// which the cards of the refetched list show. The refused call has toasted its error already.
const run = async (search: GameSearchEntry, action: GameSearchAction) => {
  if (isBusy.value) {
    return
  }
  isBusy.value = true
  try {
    await $gameSearch.apiAction(search.id, action)
    $emit('changed')
  } finally {
    isBusy.value = false
  }
}

// Cancelling ends the search for the others as well, removing deletes it
const confirmTexts = {
  cancel: 'pages.gameSearch.confirmCancel',
  remove: 'pages.gameSearch.confirmRemove',
} as const
type ConfirmedAction = keyof typeof confirmTexts

interface Confirmation {
  search: GameSearchEntry
  action: ConfirmedAction
}
const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<Confirmation>()

// the dialog is named and confirmed with the action it asks about, not with "delete"
const confirmLabel = computed(() => {
  const action = confirmDialogData.value?.action
  return action && $i18n.t(`pages.gameSearch.actions.${action}`)
})
const confirmText = computed(() => {
  const action = confirmDialogData.value?.action
  return action && $i18n.t(confirmTexts[action])
})

const isConfirmed = (action: GameSearchAction): action is ConfirmedAction =>
  action in confirmTexts

const onAction = async (search: GameSearchEntry, action: GameSearchAction) => {
  if (isConfirmed(action)) {
    onDelete({ search, action })
    return
  }
  await run(search, action)
}
const onConfirm = async ({ search, action }: Confirmation) => {
  await run(search, action)
}
</script>
