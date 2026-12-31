import { watch } from 'vue'

// Fills the form of an edit/add dialog from its entry, again each time the dialog opens. A page opens the same entry
// twice without changing `data` (or opens "add" twice with none), so a watch on `data` alone would show the edits a
// cancel discarded, or the half typed new entry. Closing leaves the form alone, so it doesn't change during the closing
// animation, and an entry that changes while the dialog is open (e.g. a reload) fills it as before.
export default function useFillOnOpen<Data>(
  props: Readonly<{ modelValue: boolean; data?: Data }>,
  fill: (data: Data | undefined) => void | Promise<void>,
): void {
  watch(
    [() => props.modelValue, () => props.data],
    async ([isOpen, data], previous) => {
      // The first call has no previous values, an empty array.
      const isClosing = previous[0] === true && !isOpen
      if (isClosing) {
        return
      }
      await fill(data)
    },
    { immediate: true },
  )
}
