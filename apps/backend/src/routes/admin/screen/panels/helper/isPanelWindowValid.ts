import type { EditScreenPanelBody } from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'

// Either side may stay open; a window whose end comes before its start would never show the panel
const isPanelWindowValid = ({
  showFrom,
  showUntil,
}: Pick<EditScreenPanelBody, 'showFrom' | 'showUntil'>): boolean =>
  showFrom === null ||
  showUntil === null ||
  new Date(showFrom).getTime() <= new Date(showUntil).getTime()

export default isPanelWindowValid
