<template>
  <span
    v-if="presence"
    class="presence-dot"
    :class="`presence-dot--${presence.state}`"
    role="img"
    :aria-label="label"
    :title="label"
    data-testid="presence-dot"
  >
    <!-- the minus of do not disturb, on top of the colour of the state -->
    <span
      v-if="presence.doNotDisturb"
      class="presence-dot__mark"
      aria-hidden="true"
      data-testid="presence-dot-mark"
    />
  </span>
</template>

<script lang="ts" setup>
import usePresence from '~/composables/usePresence'

const props = defineProps<{ userId: number }>()

const { presenceOf } = usePresence()
const $i18n = useI18n()

// undefined while the list is not there: no dot, as no colour would be true
const presence = computed(() => presenceOf(props.userId))

const label = computed(() => {
  const current = presence.value
  if (!current) {
    return ''
  }
  const state = $i18n.t(`presence.${current.state}`)
  return current.doNotDisturb
    ? `${state}, ${$i18n.t('presence.doNotDisturb')}`
    : state
})
</script>

<style lang="scss" scoped>
.presence-dot {
  position: relative;
  display: inline-block;
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  vertical-align: middle;
}

.presence-dot--online {
  background: rgb(var(--v-theme-success));
}

.presence-dot--away {
  background: rgb(var(--v-theme-warning));
}

.presence-dot--playing {
  background: rgb(var(--v-theme-info));
}

.presence-dot--offline {
  background: rgb(var(--v-theme-error));
}

// A bar in the middle of the dot, so the mark does not rely on a colour either.
.presence-dot__mark {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 6px;
  height: 2px;
  border-radius: 1px;
  background: rgb(var(--v-theme-surface));
  transform: translate(-50%, -50%);
}
</style>
