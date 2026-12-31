import type { Ref } from 'vue'

// The login dialog sits in the header, and the error page of a page that needs a login opens the same one. Its open
// state lives in useState, so both reach it.
export default function useLoginDialog(): {
  isLoginOpen: Ref<boolean>
  openLogin: () => void
} {
  const isLoginOpen = useState('loginDialog:isOpen', () => false)
  const openLogin = () => {
    isLoginOpen.value = true
  }
  return { isLoginOpen, openLogin }
}
