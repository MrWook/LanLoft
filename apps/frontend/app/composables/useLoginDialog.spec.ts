import { describe, expect, it } from 'vitest'
import useLoginDialog from './useLoginDialog'

describe('useLoginDialog', () => {
  it('should start closed', () => {
    expect(useLoginDialog().isLoginOpen.value).toBe(false)
  })

  it('should open the dialog for every caller', () => {
    const header = useLoginDialog()
    const errorPage = useLoginDialog()

    errorPage.openLogin()

    expect(header.isLoginOpen.value).toBe(true)
  })
})
