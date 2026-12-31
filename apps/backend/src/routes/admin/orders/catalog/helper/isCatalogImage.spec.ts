import type { MultipartFile } from '@fastify/multipart'
import { describe, expect, it } from 'vitest'
import isCatalogImage from './isCatalogImage'

const file = (filename: string, mimetype: string) =>
  ({ filename, mimetype }) as MultipartFile

describe('isCatalogImage', () => {
  it.each([
    ['cola.png', 'image/png'],
    ['cola.jpg', 'image/jpeg'],
    ['cola.jpeg', 'image/jpeg'],
    ['cola.webp', 'image/webp'],
    ['COLA.PNG', 'IMAGE/PNG'],
    ['cola.Jpg', 'Image/Jpeg'],
  ])('should accept %s sent as %s', (filename, mimetype) => {
    expect(isCatalogImage(file(filename, mimetype))).toBe(true)
  })

  // An svg or html page would run its script on the origin of the app, and the extension decides what the static route
  // answers with, so both have to be on the list
  it.each([
    ['cola.svg', 'image/svg+xml'],
    ['cola.html', 'text/html'],
    ['cola.svg', 'image/png'],
    ['cola.html', 'image/png'],
    ['cola.png', 'image/svg+xml'],
    ['cola.png', 'text/html'],
    ['cola.gif', 'image/gif'],
    ['cola', 'image/png'],
    ['cola.png.svg', 'image/png'],
    ['.png', 'image/png'],
  ])('should refuse %s sent as %s', (filename, mimetype) => {
    expect(isCatalogImage(file(filename, mimetype))).toBe(false)
  })
})
