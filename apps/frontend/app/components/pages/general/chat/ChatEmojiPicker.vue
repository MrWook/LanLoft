<template>
  <div class="chat-emoji-picker" data-testid="chat-emoji-picker">
    <div ref="host" />
    <!-- the short list stands in when the picker or its data can't load -->
    <div v-if="isFallback" class="chat-emoji-fallback" role="group">
      <VBtn
        v-for="emoji in FALLBACK_EMOJIS"
        :key="emoji"
        variant="text"
        size="small"
        min-width="36"
        :aria-label="emoji"
        @click="emit('pick', emoji)"
      >
        {{ emoji }}
      </VBtn>
    </div>
  </div>
</template>

<script lang="ts" setup>
interface Emits {
  pick: [emoji: string]
}

const emit = defineEmits<Emits>()
const { locale } = useI18n()

const host = ref<HTMLElement | null>(null)
const isFallback = ref(false)

const FALLBACK_EMOJIS = [
  '👍',
  '👎',
  '❤️',
  '😂',
  '😮',
  '😢',
  '😡',
  '🎉',
  '🔥',
  '👏',
  '🙏',
  '💯',
  '😀',
  '😅',
  '😉',
  '😍',
  '🤔',
  '😎',
  '🥳',
  '😴',
  '🤯',
  '👀',
  '✅',
  '❌',
  '🎮',
  '🍕',
  '🍺',
  '☕',
  '⭐',
  '💪',
  '🙌',
  '🤝',
] as const

const isGerman = () => locale.value.startsWith('de')
// Counts the mounts, so a switch of the language made while a picker loads keeps only the picker of the latest one
let mounts = 0

// The picker is a custom element that needs the DOM, so it loads on the client only, and its emoji data is a local
// asset of the build instead of a CDN request.
const mountPicker = async (mount: number) => {
  const [
    { default: Picker },
    { default: Database },
    { default: i18n },
    { default: dataSource },
  ] = await Promise.all([
    import('emoji-picker-element/picker'),
    import('emoji-picker-element/database'),
    isGerman()
      ? import('emoji-picker-element/i18n/de')
      : import('emoji-picker-element/i18n/en'),
    isGerman()
      ? import('emoji-picker-element-data/de/cldr-native/data.json?url')
      : import('emoji-picker-element-data/en/emojibase/data.json?url'),
  ])
  const pickerLocale = isGerman() ? 'de' : 'en'
  // The picker loads its data inside the custom element and only shows an error text when that fails, e.g. without
  // crypto.subtle (plain http) on a server that sends no ETag. A database of the same locale shares the picker's
  // IndexedDB, so loading it first costs nothing and lets a failure fall back to the short list.
  await new Database({ dataSource, locale: pickerLocale }).ready()
  if (mount !== mounts) {
    return
  }
  const picker = new Picker({ dataSource, i18n, locale: pickerLocale })
  picker.addEventListener('emoji-click', (event) => {
    const { unicode } = event.detail
    if (unicode !== undefined) {
      emit('pick', unicode)
    }
  })
  isFallback.value = false
  // a switch of the language replaces the picker of the language before
  host.value?.replaceChildren(picker)
}

const showPicker = async () => {
  mounts += 1
  const mount = mounts
  try {
    await mountPicker(mount)
  } catch {
    // A failure of a mount the next one overtook must not put the short list next to that one's picker
    if (mount === mounts) {
      isFallback.value = true
    }
  }
}

onMounted(showPicker)
// The picker's texts, its search and the names of its emojis are those of the language it was built with
watch(locale, showPicker)
</script>

<style scoped>
.chat-emoji-fallback {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  max-width: 320px;
  padding: 8px;
  background: rgb(var(--v-theme-surface));
}
</style>
