import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  NOTIFICATION_PATHS,
  NotificationKey,
} from '@repo/shared/src/api/notificationPaths'

const pagesDir = path.join(import.meta.dirname, '../app/pages')

// The routes Nuxt builds from the page files, as patterns: an index file is the route of its folder and a [param]
// segment takes any one segment.
const pageRoutes = fs
  .readdirSync(pagesDir, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.vue'))
  .map((file) => {
    const route = `/${file.split(path.sep).join('/')}`
      .replace(/\.vue$/, '')
      .replace(/\/index$/, '')
      .replace(/[.*+?^${}()|\\]/g, '\\$&')
      .replace(/\[[^\]]+\]/g, '[^/]+')
    return new RegExp(`^${route || '/'}$`)
  })

// The keys whose page a later task of the chat feature adds, so they leave this list with it.
const keysWithoutPageYet = new Set<string>([
  NotificationKey.CHAT_MESSAGE,
  NotificationKey.CHAT_MENTION,
])

describe('notification paths', () => {
  it('finds the pages', () => {
    expect(pageRoutes.length).toBeGreaterThan(10)
  })

  it.each(Object.entries(NOTIFICATION_PATHS))(
    'opens a page for %s',
    (key, notificationPath) => {
      if (keysWithoutPageYet.has(key)) {
        return
      }
      // a query only picks a tab of the page
      const filled = notificationPath
        .replace(/\?.*$/, '')
        .replace(/\{\w+\}/g, '1')

      expect(pageRoutes.some((route) => route.test(filled))).toBe(true)
    },
  )
})
