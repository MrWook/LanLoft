import { describe, expect, it } from 'vitest'
import useConfirmationDialog from './useConfirmationDialog'

describe('useConfirmationDialog', () => {
  it('should start closed without data', () => {
    const { isConfirmDialogOpen, confirmDialogData } = useConfirmationDialog()

    expect(isConfirmDialogOpen.value).toBe(false)
    expect(confirmDialogData.value).toBeUndefined()
  })

  it('should open with the entry to delete', () => {
    const { isConfirmDialogOpen, confirmDialogData, onDelete } =
      useConfirmationDialog<{ id: number }>()

    onDelete({ id: 3 })

    expect(isConfirmDialogOpen.value).toBe(true)
    expect(confirmDialogData.value).toEqual({ id: 3 })
  })
})
