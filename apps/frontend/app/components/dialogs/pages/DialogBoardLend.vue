<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.board.lendDialog.header')"
    :primary-text="$t('pages.board.lendDialog.submit')"
    @save="onSave"
  >
    <template #default>
      <p class="text-body-2 text-medium-emphasis mb-4">
        {{ $t('pages.board.lendDialog.text', { title: data?.title ?? '' }) }}
      </p>
      <VAutocomplete
        v-model="borrowerId"
        name="borrower"
        :label="$t('pages.board.lendDialog.borrower')"
        :items="borrowers"
        item-title="displayName"
        item-value="id"
        :rules="[ruleRequire]"
        auto-select-first
        data-testid="board-lend-borrower"
      />
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useAttendees from '~/composables/pages/general/useAttendees'
import useBoard from '~/composables/pages/general/useBoard'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'

const { ruleRequire } = useFormRules()

interface Props {
  modelValue: boolean
  data?: BoardPostEntry
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'lend'])
const isDialogOpen = useModelWrapper<boolean>(props)

// the borrowers are the attendees, so whoever holds boardLend needs attendeesList too (both are seeded for 'user')
const $attendees = useAttendees()
const $board = useBoard()

const borrowerId = ref<number | null>(null)

// the owner cannot borrow their own thing, the backend refuses it. The picker filters by the typed name, as a
// party has too many attendees to scroll through
const borrowers = computed(() =>
  $attendees.attendees.value.filter(({ id }) => id !== props.data?.author.id),
)

// the attendees come fresh each time the picker opens, as people arrive during the party
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    borrowerId.value = null
    void $attendees.load()
  }
})

const onSave = async () => {
  if (borrowerId.value === null || !props.data) {
    return
  }
  const success = await $board.lend(props.data.id, borrowerId.value)
  if (success) {
    $emit('lend')
    isDialogOpen.value = false
  }
}
</script>
