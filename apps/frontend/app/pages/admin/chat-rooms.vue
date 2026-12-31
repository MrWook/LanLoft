<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="chatRooms"
        :allowed="isAllowed"
        @add="onAdd"
      />
    </VCol>
    <VCol v-if="isLoadFailed" cols="12">
      <LoadFailed :on-retry="refresh" />
    </VCol>
    <VCol v-else cols="12" class="entry-row">
      <DataTableCards
        :headers="headers"
        :items="rooms"
        item-value="id"
        :items-per-page="-1"
        hide-default-footer
      >
        <template #[`item.name`]="{ item }">
          {{ item.name }}
          <VChip
            v-if="item.isReadOnly"
            :prepend-icon="mdiBullhornOutline"
            size="small"
            class="ml-2"
            data-testid="chat-room-read-only-chip"
          >
            {{ $t('pages.chatRooms.readOnlyChip') }}
          </VChip>
        </template>
        <template #[`item.actions`]="{ item }">
          <div v-if="isAllowed" class="d-flex justify-end ga-1">
            <VBtn
              :icon="mdiArrowUp"
              :aria-label="$t('pages.chatRooms.moveUp')"
              :disabled="isMoving || rooms[0]?.id === item.id"
              data-testid="chat-room-move-up"
              density="compact"
              variant="plain"
              @click.stop="onMove(item, -1)"
            />
            <VBtn
              :icon="mdiArrowDown"
              :aria-label="$t('pages.chatRooms.moveDown')"
              :disabled="isMoving || rooms[rooms.length - 1]?.id === item.id"
              data-testid="chat-room-move-down"
              density="compact"
              variant="plain"
              @click.stop="onMove(item, 1)"
            />
            <ButtonEdit :label="item.name ?? ''" @click.stop="onEdit(item)" />
            <ButtonDelete
              :label="item.name ?? ''"
              @click.stop="onDelete(item)"
            />
          </div>
        </template>
      </DataTableCards>
    </VCol>
    <DialogEditAdd
      v-model="isDialogOpen"
      :title="$t('pages.chatRooms.dialog.header')"
      :edit-title="$t('pages.chatRooms.dialog.editHeader')"
      :is-edit="editing !== null"
      :on-save="onSubmit"
      :on-edit="onSubmit"
    >
      <VTextField
        v-model="name"
        name="name"
        :label="$t('pages.chatRooms.dialog.name')"
        :counter="CHAT_NAME_MAX_LENGTH"
        :maxlength="CHAT_NAME_MAX_LENGTH"
        :rules="[ruleFilled, ruleNameLength]"
      />
      <VSwitch
        v-model="isReadOnly"
        name="isReadOnly"
        color="primary"
        :label="$t('pages.chatRooms.dialog.readOnly')"
        :hint="$t('pages.chatRooms.dialog.readOnlyHint')"
        persistent-hint
      />
    </DialogEditAdd>
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :item-name="confirmDialogData?.name ?? undefined"
      @confirm="onConfirmRemove"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiArrowDown, mdiArrowUp, mdiBullhornOutline } from '@mdi/js'
import { onScopeDispose } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import type { ChatRoom } from '@repo/shared/src/api/admin/chatRooms/chatRooms.schema'
import type { ChatRoomsPayload } from '@repo/shared/src/api/admin/chatRooms/chatRooms.schema'
import {
  CHAT_NAME_MAX_LENGTH,
  type ChatRoomBody,
} from '@repo/shared/src/api/general/chat/chat.schema'
import DataTableCards from '~/components/common/DataTableCards.vue'
import LoadFailed from '~/components/common/LoadFailed.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import usePermissions from '~/composables/usePermissions'
import useApiCall from '~/composables/utils/useApiCall'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useFormRules from '~/composables/utils/useFormRules'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import type { DataTableHeader } from '~/types'

const API_PATH = '/admin/chat-rooms'

const $i18n = useI18n()
useHead({ title: computed(() => $i18n.t('menu.admin.chatRooms')) })

// One permission covers the list and every change.
const $permissions = usePermissions()
const isAllowed = computed(() => {
  return $permissions.checkPermissionByRouteName('chatRoomsManage')
})

const { data: loaded, refresh } = await useAsyncData(
  'chat-rooms-admin-list',
  async () => {
    const response = await useApiCall<ChatRoomsPayload>(API_PATH, {})
    return response?.rooms ?? null
  },
)
// The room routes publish no topic but a chat event per room, to every holder of chatList: another admin's change
// reloads the list, since the reorder refuses a list that lacks or adds a room. A reorder sends one event per room, so
// a burst of them loads once.
const RELOAD_DELAY = 200
if (!import.meta.server) {
  const { $liveUpdates } = useNuxtApp()
  const reload = useDebounceFn(refresh, RELOAD_DELAY)
  const unsubscribes = [
    $liveUpdates.onChat((event) => {
      if (event.kind === 'conversation.changed') {
        void reload()
      }
    }),
    // the events sent while the socket was down are lost
    $liveUpdates.onReconnect(() => {
      void refresh()
    }),
  ]
  onScopeDispose(() => {
    unsubscribes.forEach((unsubscribe) => {
      unsubscribe()
    })
  })
}
const all = useLastLoaded(loaded, [])
const isLoadFailed = useLoadFailed(loaded)
// A room that a feature owns is named and ordered by that feature, so the backend refuses every change to it.
const rooms = computed(() => all.value.filter((r) => r.ownerFeature === null))

const headers: DataTableHeader[] = [
  {
    title: $i18n.t('pages.chatRooms.table.name'),
    key: 'name',
    sortable: false,
  },
  {
    title: $i18n.t('pages.chatRooms.table.actions'),
    key: 'actions',
    width: 200,
    sortable: false,
    align: 'end',
  },
]

const isDialogOpen = ref(false)
// null adds a room
const editing = ref<ChatRoom | null>(null)
const name = ref('')
const isReadOnly = ref(false)
const onAdd = () => {
  editing.value = null
  name.value = ''
  isReadOnly.value = false
  isDialogOpen.value = true
}
const onEdit = (target: ChatRoom) => {
  editing.value = target
  name.value = target.name ?? ''
  isReadOnly.value = target.isReadOnly
  isDialogOpen.value = true
}
// the backend refuses a name of only spaces as well
// The backend refuses a name of spaces alone or one longer than its column. The dialog saves without validating
// the form, so the save checks both again.
const { ruleFilled, ruleMaxLength } = useFormRules()
const ruleNameLength = ruleMaxLength(CHAT_NAME_MAX_LENGTH)

const onSubmit = async () => {
  const trimmed = name.value.trim()
  if (trimmed === '' || trimmed.length > CHAT_NAME_MAX_LENGTH) {
    return
  }
  const body: ChatRoomBody = { name: trimmed, isReadOnly: isReadOnly.value }
  const target = editing.value
  const response = await useApiCall<unknown>(
    target ? `${API_PATH}/${target.id}` : API_PATH,
    { method: target ? 'put' : 'post', body },
  )
  if (response) {
    isDialogOpen.value = false
    await refresh()
    return
  }
  // An admin without chatList gets no events, and the room may be gone or renamed meanwhile
  if (target) {
    await refresh()
  }
}

// The buttons wait for the answer, so a second click can't send a list made from the old order.
const isMoving = ref(false)
const onMove = async (target: ChatRoom, step: -1 | 1) => {
  const ids = rooms.value.map(({ id }) => id)
  const from = ids.indexOf(target.id)
  const to = from + step
  if (from === -1 || to < 0 || to >= ids.length) {
    return
  }
  ;[ids[from], ids[to]] = [ids[to], ids[from]]
  isMoving.value = true
  try {
    await useApiCall<true>(`${API_PATH}/order`, {
      method: 'put',
      body: { ids },
    })
    // Loaded either way: a refused order most likely came from a list another admin changed meanwhile, and the next
    // one needs the new list
    await refresh()
  } finally {
    isMoving.value = false
  }
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<ChatRoom>()
const onConfirmRemove = async (target: ChatRoom) => {
  await useApiCall<true>(`${API_PATH}/${target.id}`, {
    method: 'delete',
  })
  // a room deleted by another admin meanwhile answers 404 and leaves the page's list
  await refresh()
}
</script>
