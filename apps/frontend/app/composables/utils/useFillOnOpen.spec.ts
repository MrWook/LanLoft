import { describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import useFillOnOpen from './useFillOnOpen'

interface Entry {
  id: number
}

const setup = (modelValue = false, data?: Entry) => {
  const props = reactive<{ modelValue: boolean; data?: Entry }>({
    modelValue,
    data,
  })
  const fill = vi.fn()
  useFillOnOpen(props, fill)
  return { props, fill }
}

describe('useFillOnOpen', () => {
  it('should fill the form right away', () => {
    const { fill } = setup(false, { id: 1 })

    expect(fill).toHaveBeenCalledExactlyOnceWith({ id: 1 })
  })

  it('should fill the form again when the same entry is opened again', async () => {
    const { props, fill } = setup(false, { id: 1 })

    props.modelValue = true
    await nextTick()
    props.modelValue = false
    await nextTick()
    props.modelValue = true
    await nextTick()

    expect(fill).toHaveBeenCalledTimes(3)
    expect(fill).toHaveBeenLastCalledWith({ id: 1 })
  })

  it('should empty the form again when add is opened again', async () => {
    const { props, fill } = setup(true)

    props.modelValue = false
    await nextTick()
    props.modelValue = true
    await nextTick()

    expect(fill).toHaveBeenCalledTimes(2)
    expect(fill).toHaveBeenLastCalledWith(undefined)
  })

  it('should leave the form alone while the dialog closes', async () => {
    const { props, fill } = setup(true, { id: 1 })

    props.modelValue = false
    await nextTick()

    expect(fill).toHaveBeenCalledOnce()
  })

  // A page that clears its selection on close must not refill a closing dialog with an empty form.
  it('should leave the form alone when the entry goes away with the closing', async () => {
    const { props, fill } = setup(true, { id: 1 })

    props.modelValue = false
    props.data = undefined
    await nextTick()

    expect(fill).toHaveBeenCalledOnce()
  })

  it('should fill the form with an entry that changes while the dialog is open', async () => {
    const { props, fill } = setup(true, { id: 1 })

    props.data = { id: 2 }
    await nextTick()

    expect(fill).toHaveBeenLastCalledWith({ id: 2 })
  })

  it('should fill the form with an entry that changes while the dialog is closed', async () => {
    const { props, fill } = setup(false, { id: 1 })

    props.data = { id: 2 }
    await nextTick()

    expect(fill).toHaveBeenLastCalledWith({ id: 2 })
  })

  it('should fill the form once when an entry is opened in one go', async () => {
    const { props, fill } = setup(false)

    props.modelValue = true
    props.data = { id: 3 }
    await nextTick()

    expect(fill).toHaveBeenCalledTimes(2)
    expect(fill).toHaveBeenLastCalledWith({ id: 3 })
  })
})
