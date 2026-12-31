<template>
  <div>
    <LayoutWidgetGrid>
      <GameSearchCard
        v-for="search in searches"
        :key="search.id"
        :search="search"
        :actions="actionsOf(search)"
        :pending-action="
          pending?.searchId === search.id ? pending.action : null
        "
        :is-busy="pending !== null"
        :servers="serversOf(search)"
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
import useGameServers from '~/composables/pages/gaming/useGameServers'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useUser from '~/composables/useUser'
import shortName from '~/utils/shortName'
import gameSearchActions, {
  type GameSearchAction,
} from '~/utils/gameSearchActions'
import type { GameSearchEntry } from '@repo/shared/src/api/gaming/gameSearch/gameSearchList.schema'
import type { ListGameServerPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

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

// The server list is public and names the game like the search does, so a card shows where its game runs. It loads
// in the browser only, a card without servers is complete while it waits; a failed reload keeps the shown servers.
const $gameServers = useGameServers()
const servers = ref<ListGameServerPayloadSchema>([])
const newestServers = useNewestRequest()
const loadServers = async () => {
  const list = await newestServers(async () => await $gameServers.apiList())
  if (list) {
    servers.value = list
  }
}
onMounted(loadServers)
useLiveUpdates(LiveUpdateTopic.GAME_SERVERS, loadServers)

// only the servers that answered the last poll, an offline or unknown one is no place to meet
const serversOf = (search: GameSearchEntry) =>
  servers.value
    .filter(
      (server) =>
        server.gameName === search.gameName && server.info.online === true,
    )
    .map((server) => server.info.socketAddress)

// A second click while a call is on its way would send the same change again, which the backend refuses with an error
// after the success of the first. The card shows which of its buttons is on its way.
const pending = ref<{ searchId: number; action: GameSearchAction } | null>(null)

// Reports a change after every call, a refused one too: a join that came too late means the search filled up meanwhile,
// which the cards of the refetched list show. The refused call has toasted its error already.
const run = async (search: GameSearchEntry, action: GameSearchAction) => {
  if (pending.value) {
    return
  }
  pending.value = { searchId: search.id, action }
  try {
    await $gameSearch.apiAction(search.id, action)
    $emit('changed')
  } finally {
    pending.value = null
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
// The question names the game and who posted it, so an organizer deleting among many cards sees which one goes
const confirmText = computed(() => {
  const confirmation = confirmDialogData.value
  if (!confirmation) {
    return undefined
  }
  const { search, action } = confirmation
  const creator = search.players.find(
    (player) => player.id === search.creatorUserId,
  )
  return $i18n.t(confirmTexts[action], {
    game: shortName(search.gameName),
    creator: creator?.displayName ?? '',
  })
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
