<template>
  <VSnackbar
    v-model="usedActive"
    :timeout="timeout"
    :color="color"
    class="application"
    right
    data-testid="toast"
    @click="toast.dismiss"
  >
    <VIcon v-if="icon" dark left>
      {{ icon }}
    </VIcon>
    {{ message }}
  </VSnackbar>
</template>

<script lang="ts" setup>
import useToast, { ToastType } from '~/composables/utils/useToast'

const toast = useToast()
const timeout = 6000

const colorMapping = {
  [ToastType.SUCCESS]: 'success',
  [ToastType.WARNING]: 'warning',
  [ToastType.ERROR]: 'error',
  [ToastType.INFO]: 'info',
}

const iconMapping = {
  [ToastType.SUCCESS]: 'mdi-check',
  [ToastType.WARNING]: 'mdi-alert',
  [ToastType.ERROR]: 'mdi-alert-octagon',
  [ToastType.INFO]: 'mdi-information',
}

const color = computed(() => {
  if (toast.type.value) {
    return colorMapping[toast.type.value]
  }
  return ''
})

const icon = computed(() => {
  if (toast.type.value) {
    return iconMapping[toast.type.value]
  }
  return ''
})

// this computed is needed because for some reason the direct access of the message will result in
// " around the message
const message = computed(() => {
  if (toast.message.value) {
    return toast.message.value
  }
  return ''
})

const usedActive = computed({
  get() {
    return toast.active.value
  },
  set(value) {
    if (!value) {
      toast.dismiss()
    }
  },
})
</script>
