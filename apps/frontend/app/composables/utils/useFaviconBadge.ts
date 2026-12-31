import { onScopeDispose, watch, type Ref } from 'vue'
import { CHAT_UNREAD_CAP } from '@repo/shared/src/api/general/chat/chat.schema'

const ICON_SOURCE = '/favicon-32x32.png'
const SIZE = 32
const BADGE_HEIGHT = 20
const BADGE_COLOR = '#d32f2f'

interface IconLink {
  element: HTMLLinkElement
  href: string
  type: string
}

const loadIcon = (): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      resolve(image)
    }
    image.onerror = () => {
      reject(new Error(`could not load ${ICON_SOURCE}`))
    }
    image.src = ICON_SOURCE
  })
}

// The icon with a red pill in its upper right corner, which holds the count like the menu's badge. Null where the
// browser draws nothing (no canvas), so the tab keeps the plain icon.
const drawBadge = (icon: HTMLImageElement, label: string): string | null => {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const context = canvas.getContext('2d')
  if (!context) {
    return null
  }
  context.drawImage(icon, 0, 0, SIZE, SIZE)
  context.font = `bold ${label.length === 1 ? '16' : '13'}px sans-serif`
  const width = Math.min(
    SIZE,
    Math.max(BADGE_HEIGHT, context.measureText(label).width + 6),
  )
  const radius = BADGE_HEIGHT / 2
  context.fillStyle = BADGE_COLOR
  context.beginPath()
  context.roundRect(SIZE - width, 0, width, BADGE_HEIGHT, radius)
  context.fill()
  context.fillStyle = '#ffffff'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(label, SIZE - width / 2, radius + 1)
  return canvas.toDataURL('image/png')
}

// Puts the unread count of the chat into the tab's icon, like other messengers do, so a viewer sees it from another
// tab. The icon links of the head get the drawn icon and their own href back at 0.
export default function useFaviconBadge(count: Readonly<Ref<number>>): void {
  if (import.meta.server) {
    return
  }
  let links: IconLink[] | undefined
  let icon: Promise<HTMLImageElement> | undefined
  // Drawing waits for the icon, so a count that changed meanwhile wins over the one that started the drawing.
  let drawing = 0

  const iconLinks = () => {
    links ??= [
      ...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'),
    ].map((element) => ({
      element,
      href: element.getAttribute('href') ?? '',
      type: element.getAttribute('type') ?? '',
    }))
    return links
  }

  const restore = () => {
    for (const { element, href, type } of iconLinks()) {
      element.setAttribute('href', href)
      if (type) {
        element.setAttribute('type', type)
      } else {
        element.removeAttribute('type')
      }
    }
  }

  const show = async (value: number) => {
    drawing += 1
    const current = drawing
    if (value <= 0) {
      restore()
      return
    }
    icon ??= loadIcon()
    const loaded = await icon
    if (current !== drawing) {
      return
    }
    const label =
      value > CHAT_UNREAD_CAP ? `${String(CHAT_UNREAD_CAP)}+` : String(value)
    const url = drawBadge(loaded, label)
    if (url === null) {
      return
    }
    for (const { element } of iconLinks()) {
      element.setAttribute('href', url)
      element.setAttribute('type', 'image/png')
    }
  }

  const logFailure = (error: unknown) => {
    // A failed load is tried again with the next count.
    icon = undefined
    console.error(error)
  }

  watch(
    count,
    (value) => {
      show(value).catch(logFailure)
    },
    { immediate: true },
  )
  onScopeDispose(() => {
    drawing += 1
    if (links) {
      restore()
    }
  })
}
