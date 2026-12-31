<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.duty.dialog.header')"
    :edit-title="$t('pages.duty.dialog.editHeader')"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.title"
            name="title"
            :label="$t('pages.duty.dialog.title')"
            :counter="DUTY_TITLE_MAX_LENGTH"
            :maxlength="DUTY_TITLE_MAX_LENGTH"
            :rules="[ruleRequireText]"
            data-testid="duty-dialog-title"
          />
        </VCol>
        <VCol cols="12">
          <!-- searchable, as a party has a hundred users; cleared, the shift is free for anyone to take -->
          <VAutocomplete
            v-model="model.userId"
            name="userId"
            :label="$t('pages.duty.dialog.user')"
            :placeholder="$t('pages.duty.dialog.unassigned')"
            persistent-placeholder
            :items="userItems"
            item-title="displayName"
            item-value="id"
            clearable
            data-testid="duty-dialog-user"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <!-- the native picker in the device zone, like the poll dialog -->
          <VTextField
            v-model="model.start"
            name="start"
            type="datetime-local"
            :label="$t('pages.duty.dialog.start')"
            :rules="[ruleRequire]"
            data-testid="duty-dialog-start"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            ref="endField"
            v-model="model.end"
            name="end"
            type="datetime-local"
            :label="$t('pages.duty.dialog.end')"
            :rules="[ruleRequire, ruleEndAfterStart]"
            data-testid="duty-dialog-end"
          />
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="model.note"
            name="note"
            :label="$t('pages.duty.dialog.note')"
            :counter="DUTY_NOTE_MAX_LENGTH"
            :maxlength="DUTY_NOTE_MAX_LENGTH"
            rows="2"
            auto-grow
            data-testid="duty-dialog-note"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import { addHours, format, startOfHour } from 'date-fns'
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useDuty from '~/composables/pages/general/useDuty'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import type { DutyUserEntry } from '@repo/shared/src/api/general/duty/dutyUsers.schema'
import {
  DUTY_NOTE_MAX_LENGTH,
  DUTY_TITLE_MAX_LENGTH,
} from '@repo/shared/src/api/general/duty/dutyFields.schema'

const { ruleRequire } = useFormRules()

interface Props {
  modelValue: boolean
  data?: DutyShiftEntry
}

interface DutyForm {
  title: string
  userId: number | null
  // the local time of the datetime-local field, e.g. "2019-11-22T15:00"
  start: string
  end: string
  note: string
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()

const isEdit = computed(() => Boolean(props.data))

const toLocalDateTime = (date: Date) => format(date, "yyyy-MM-dd'T'HH:mm")

const createEmptyForm = (): DutyForm => {
  const start = startOfHour(addHours(new Date(), 1))
  return {
    title: '',
    userId: null,
    start: toLocalDateTime(start),
    end: toLocalDateTime(addHours(start, 2)),
    note: '',
  }
}
const model = ref<DutyForm>(createEmptyForm())

// the server refuses titles of only spaces as well
const ruleRequireText = (value: string) => ruleRequire(value.trim())
const ruleEndAfterStart = (value: string) =>
  !value ||
  !model.value.start ||
  new Date(value) > new Date(model.value.start) ||
  $i18n.t('pages.duty.dialog.endAfterStart')

// A field is validated when its own value changes, so an error under the end would stay after the start is moved
// before it, and a start moved past the end would show none until the save.
const endField = useTemplateRef<{ validate: () => Promise<string[]> }>(
  'endField',
)
watch(
  () => model.value.start,
  () => {
    if (model.value.end) {
      void endField.value?.validate()
    }
  },
)

// The names come from the duty route, which the planners may read, not from the user admin list, which a planner
// who is no admin is refused.
const $duty = useDuty()
const users = ref<DutyUserEntry[]>([])
const loadUsers = async () => {
  users.value = await $duty.apiUsers()
}
watch(
  isDialogOpen,
  (isOpen) => {
    if (isOpen) {
      void loadUsers()
      // the default start is the next hour, which a dialog left alive since an earlier opening has outlived
      if (!props.data) {
        model.value = createEmptyForm()
      }
    }
  },
  { immediate: true },
)

// The route lists the active users only, so the person a shift went to before they were deactivated is added from
// the shift itself, otherwise the field would show a bare id.
const userItems = computed(() => {
  const assigned = props.data?.user
  return assigned && !users.value.some(({ id }) => id === assigned.id)
    ? [...users.value, assigned]
    : users.value
})

const toBody = () => ({
  title: model.value.title.trim(),
  userId: model.value.userId,
  start: new Date(model.value.start).toISOString(),
  end: new Date(model.value.end).toISOString(),
  note: model.value.note.trim(),
})

const dialogClose = () => {
  isDialogOpen.value = false
}

const onSave = async () => {
  if (!(new Date(model.value.end) > new Date(model.value.start))) {
    return
  }
  const success = await $duty.create(toBody())
  if (success) {
    $emit('save')
    model.value = createEmptyForm()
    dialogClose()
  }
}

watch(
  () => props.data,
  (shift) => {
    model.value = shift
      ? {
          title: shift.title,
          userId: shift.user?.id ?? null,
          start: toLocalDateTime(new Date(shift.start)),
          end: toLocalDateTime(new Date(shift.end)),
          note: shift.note ?? '',
        }
      : createEmptyForm()
  },
  { immediate: true },
)

const onEdit = async () => {
  if (!(new Date(model.value.end) > new Date(model.value.start))) {
    return
  }
  const { data } = props
  if (!data) {
    return
  }
  // The holder the dialog loaded, so the server refuses the save when a take or another edit came first
  const result = await $duty.update(data.id, {
    ...toBody(),
    expectedUserId: data.user?.id ?? null,
  })
  if (result === 'saved') {
    $emit('edit')
  }
  // the list shows the new holder already, and the form would still save the old one
  if (result !== 'failed') {
    dialogClose()
  }
}
</script>
