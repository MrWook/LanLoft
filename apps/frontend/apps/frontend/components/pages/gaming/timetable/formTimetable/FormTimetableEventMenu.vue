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
          <b>{{ event.title }}</b>
          <VSpacer />
          {{ event.content }}
        </VCol>
      </VRow>
    </template>
    <LayoutWidget :title="event.title" :enable-content-actions="true">
      <template #widget-header-action>
        <ButtonDelete
          v-if="event.deletable"
          class="float-right"
          @click="onDelete(event)"
        />
        <ButtonEdit
          v-if="event.editable"
          class="float-right"
          @click="onEdit(event)"
        />
      </template>
      <template #widget-content>
        {{ event.content }}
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

interface Props {
  event: TimetableEvent
}

defineProps<Props>()

const $emit = defineEmits(['edit', 'delete'])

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
