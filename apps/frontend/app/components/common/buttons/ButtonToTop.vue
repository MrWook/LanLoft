<template>
  <VLayoutItem
    v-scroll="onScroll"
    class="text-end pointer-events-none"
    model-value
    position="bottom"
    size="88"
    data-testid="button-to-top-layout"
  >
    <div class="ma-4">
      <VFabTransition>
        <VBtn
          v-show="model"
          class="mt-auto pointer-events-initial"
          :icon="mdiChevronUp"
          :aria-label="$t('toTop')"
          size="large"
          @click="onClick"
        />
      </VFabTransition>
    </div>
  </VLayoutItem>
</template>

<script lang="ts" setup>
import { mdiChevronUp } from '@mdi/js'
const model = ref(false)

function onScroll() {
  model.value = window.scrollY > 200
}

function onClick() {
  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  })
}
</script>

<style scoped>
.pointer-events-none {
  pointer-events: none;
}

.pointer-events-initial {
  pointer-events: initial;
}
</style>
