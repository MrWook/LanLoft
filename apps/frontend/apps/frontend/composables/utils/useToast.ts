export enum ToastType {
  SUCCESS = 'success',
  INFO = 'info',
  ERROR = 'error',
  WARNING = 'warn',
}

export interface ToastShow {
  type: ToastType
  message: string
}

export interface ToastState {
  active: boolean
  type: ToastType | null
  message: string | null
}

export default () => {
  // Kept per Nuxt app, not per module: on the server a module's state would be shared by every request, so a toast of
  // one user's request could show up in another user's page.
  const state = useState<ToastState>('toast', () => ({
    active: false,
    type: null,
    message: null,
  })).value
  const show = ({ type, message }: ToastShow) => {
    state.active = true
    state.type = type
    state.message = message
  }
  const dismiss = () => {
    state.active = false
    state.type = null
    state.message = null
  }
  const error = (message: string) => {
    show({ type: ToastType.ERROR, message })
  }

  const success = (message: string) => {
    show({ type: ToastType.SUCCESS, message })
  }

  const info = (message: string) => {
    show({ type: ToastType.INFO, message })
  }

  const warning = (message: string) => {
    show({ type: ToastType.WARNING, message })
  }
  return {
    ...toRefs(state),
    show,
    dismiss,
    error,
    success,
    info,
    warning,
  }
}
