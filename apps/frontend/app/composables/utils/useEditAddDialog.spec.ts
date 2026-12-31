import { describe, expect, it } from 'vitest'
import useEditAddDialog from './useEditAddDialog'

describe('useEditAddDialog', () => {
  it('should start closed without data', () => {
    const { isDialogEditAddOpen, editData } = useEditAddDialog()

    expect(isDialogEditAddOpen.value).toBe(false)
    expect(editData.value).toBeUndefined()
  })

  it('should open with the entry to edit', () => {
    const { isDialogEditAddOpen, editData, openEdit } = useEditAddDialog<{
      id: number
    }>()

    openEdit({ id: 3 })

    expect(isDialogEditAddOpen.value).toBe(true)
    expect(editData.value).toEqual({ id: 3 })
  })

  it('should open without the previously edited entry when adding', () => {
    const { isDialogEditAddOpen, editData, openEdit, openAdd } =
      useEditAddDialog<{ id: number }>()
    openEdit({ id: 3 })
    isDialogEditAddOpen.value = false

    openAdd()

    expect(isDialogEditAddOpen.value).toBe(true)
    expect(editData.value).toBeUndefined()
  })
})
