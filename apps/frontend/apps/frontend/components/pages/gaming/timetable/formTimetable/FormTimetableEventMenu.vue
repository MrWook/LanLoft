<template>
  <VMenu
    v-model="isOpen"
    :close-on-content-click="false"
    activator="parent"
    location="end"
  >
    <template #activator>
      <VRow>
        <VCol cols="12">
          <p>
            <b>{{ typedEvent.title }}</b>
          </p>
          <p class="mb-2">
            {{ format(typedEvent.start, 'HH:mm') }}-
            {{ format(typedEvent.end, 'HH:mm') }}
          </p>
          <p>{{ typedEvent.content }}</p>
        </VCol>
      </VRow>
    </template>
    <LayoutWidget :title="typedEvent.title" :enable-content-actions="true">
      <template #widget-header-action>
        <ButtonDelete
          v-if="typedEvent.deletable"
          class="float-right"
          @click="onDelete(typedEvent)"
        />
        <ButtonEdit
          v-if="typedEvent.editable"
          class="float-right"
          @click="onEdit(typedEvent)"
        />
      </template>
      <template #widget-content>
        {{ typedEvent.content }}
      </template>
      <template #widget-content-action>
        <VBtn color="secondary" @click="cancel">
          {{ $t('form.cancel') }}
        </VBtn>
      </template>
    </LayoutWidget>
  </VMenu>
</template>

<script lang="ts" setup>
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import type { TimetableEvent } from '~/components/pages/gaming/timetable/formTimetable/formTimetable.props'
// @ts-expect-error what the fuck
import type { CalendarEvent } from 'vuetify/lib/components/VCalendar/types'
import { format } from 'date-fns'

interface Props {
  event: CalendarEvent
}

const props = defineProps<Props>()

const $emit = defineEmits(['edit', 'delete'])

const typedEvent = computed(() => {
  return props.event as TimetableEvent
})

const isOpen = ref(false)

const cancel = () => {
  isOpen.value = false
}
const onEdit = (timeTableEvent: TimetableEvent) => {
  $emit('edit', {
    id: timeTableEvent.id,
    start: timeTableEvent.start,
    end: timeTableEvent.end,
    title: timeTableEvent.title,
    content: timeTableEvent.content,
  })
  cancel()
}
const onDelete = (timeTableEvent: TimetableEvent) => {
  $emit('delete', {
    id: timeTableEvent.id,
    start: timeTableEvent.start,
    end: timeTableEvent.end,
    title: timeTableEvent.title,
    content: timeTableEvent.content,
  })
  cancel()
}
</script>
<style scoped>
.max-height {
  height: 100%;
}
</style>
