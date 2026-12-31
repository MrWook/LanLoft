<template>
  <VBtn
    :icon="mdiArrowLeft"
    :to="to"
    :aria-label="$t('back')"
    data-testid="button-back"
  />
</template>

<script lang="ts" setup>
import { mdiArrowLeft } from '@mdi/js'
interface Props {
  to: string
}

defineProps<Props>()
</script>
