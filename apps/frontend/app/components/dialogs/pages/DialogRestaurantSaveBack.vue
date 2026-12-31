<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('pages.restaurants.saveBackDialog.header')"
    :btn-primary-text="$t('pages.restaurants.saveBackDialog.confirm')"
    :btn-primary-show="hasChanges"
    :is-loading="isSaving"
    :max-width="560"
    @save="save"
  >
    <template #default>
      <p
        v-if="!diff"
        class="text-medium-emphasis"
        data-testid="restaurant-save-back-unavailable"
      >
        {{
          isLoaded
            ? $t('pages.restaurants.saveBackDialog.unavailable')
            : $t('pages.restaurants.saveBackDialog.loading')
        }}
      </p>
      <p v-else-if="!hasChanges" data-testid="restaurant-save-back-up-to-date">
        {{ $t('pages.restaurants.saveBackDialog.upToDate', { name }) }}
      </p>
      <template v-else>
        <p class="mb-2">
          {{ $t('pages.restaurants.saveBackDialog.text', { name }) }}
        </p>
        <template v-if="diff.added.length">
          <div class="text-subtitle-2">
            {{ $t('pages.restaurants.saveBackDialog.added') }}
          </div>
          <ul data-testid="restaurant-save-back-added">
            <li v-for="(dish, index) in diff.added" :key="index">{{ dish }}</li>
          </ul>
        </template>
        <template v-if="diff.changed.length">
          <div class="text-subtitle-2">
            {{ $t('pages.restaurants.saveBackDialog.changed') }}
          </div>
          <ul data-testid="restaurant-save-back-changed">
            <li v-for="(change, index) in diff.changed" :key="index">
              {{ change.name }}: {{ $n(change.from / 100, 'currency') }} &rarr;
              {{ $n(change.to / 100, 'currency') }}
            </li>
          </ul>
        </template>
        <template v-if="diff.removed.length">
          <div class="text-subtitle-2">
            {{ $t('pages.restaurants.saveBackDialog.removed') }}
          </div>
          <ul data-testid="restaurant-save-back-removed">
            <li v-for="(dish, index) in diff.removed" :key="index">
              {{ dish }}
            </li>
          </ul>
        </template>
      </template>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useRestaurants from '~/composables/pages/general/useRestaurants'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import restaurantMenuDiff from '~/utils/restaurantMenuDiff'
import type { Restaurant } from '@repo/shared/src/api/general/restaurants/restaurant.schema'

interface Props {
  modelValue: boolean
  runId: number
  restaurantId: number
  // The run's dishes as the page has them now.
  runMenu: { name: string; price: number }[]
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $restaurants = useRestaurants()

const restaurant = ref<Restaurant | null>(null)
// Tells a restaurant that is still loading from one the list does not hold.
const isLoaded = ref(false)
const isSaving = ref(false)

// The restaurant is read from the list at every opening, since another host may have saved to it since.
const load = async () => {
  isLoaded.value = false
  const restaurants = await $restaurants.list()
  restaurant.value =
    restaurants.find((entry) => entry.id === props.restaurantId) ?? null
  isLoaded.value = true
}

watch(isDialogOpen, async (isOpen) => {
  if (isOpen) {
    await load()
  }
})
onMounted(async () => {
  if (isDialogOpen.value) {
    await load()
  }
})

const name = computed(() => restaurant.value?.name ?? '')
const diff = computed(() =>
  restaurant.value
    ? restaurantMenuDiff(restaurant.value.menu, props.runMenu)
    : null,
)
const hasChanges = computed(
  () =>
    diff.value !== null &&
    diff.value.added.length +
      diff.value.changed.length +
      diff.value.removed.length >
      0,
)

const save = async () => {
  if (!restaurant.value) {
    return
  }
  isSaving.value = true
  const isSaved = await $restaurants.saveBack(
    props.runId,
    restaurant.value.updatedAt,
  )
  isSaving.value = false
  if (isSaved) {
    $emit('save')
    isDialogOpen.value = false
    return
  }
  // A refused save back may come from a menu another host saved meanwhile, so the dialog shows the menu as it is now.
  await load()
}
</script>
