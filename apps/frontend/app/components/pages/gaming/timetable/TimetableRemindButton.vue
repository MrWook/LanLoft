<template>
  <VBtn
    :aria-label="label"
    :aria-pressed="reminded"
    :color="reminded ? 'primary' : undefined"
    :title="label"
    data-testid="timetable-remind"
    density="comfortable"
    icon
    size="small"
    variant="text"
    @click="$emit('toggle')"
  >
    <VIcon :icon="reminded ? mdiBell : mdiBellOutline" />
  </VBtn>
</template>

<script lang="ts" setup>
import { mdiBell, mdiBellOutline } from '@mdi/js'

interface Props {
  reminded: boolean
}

const props = defineProps<Props>()

defineEmits<{
  toggle: []
}>()

const $i18n = useI18n()
const label = computed(() => {
  return $i18n.t(
    props.reminded
      ? 'pages.timetable.remind.remove'
      : 'pages.timetable.remind.set',
  )
})
</script>
