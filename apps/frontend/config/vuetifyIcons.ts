import type { IconOptions } from 'vuetify'
import { aliases, mdi } from 'vuetify/iconsets/mdi-svg'

// SVG paths from @mdi/js instead of the @mdi/font webfont: only the icons the
// app imports end up in the bundle, the webfont and its css load every icon
export default {
  defaultSet: 'mdi',
  aliases,
  sets: { mdi },
} satisfies IconOptions
