<template>
  <VImg v-bind="$attrs">
    <template #error>
      <VImg
        :src="$config.public.imageNotFound"
        alt="Image not available"
        title="Fallback image"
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
