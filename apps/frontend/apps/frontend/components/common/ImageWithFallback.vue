<template>
  <VImg v-bind="$attrs">
    <template #error>
      <!-- names what is missing, a decorative image without alt stays decorative -->
      <VImg
        :src="$config.public.imageNotFound"
        :alt="$attrs.alt ? $t('imageNotAvailable', { name: $attrs.alt }) : ''"
        loading="lazy"
      />
    </template>
    <!--    eslint-disable-next-line vue/valid-v-slot-->
    <template v-for="(_, name) in $slots" #[name]="slotProps">
      <slot :name="name" v-bind="slotProps" />
    </template>
  </VImg>
</template>

<script setup>
const $config = useRuntimeConfig()
</script>
