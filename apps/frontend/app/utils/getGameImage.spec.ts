import { describe, expect, it } from 'vitest'
import getGameImage from './getGameImage'

describe('getGameImage', () => {
  it('should return the box art of the eti game below the image url', () => {
    expect(getGameImage('https://images.test', 'cod2')).toBe(
      'https://images.test/eti/cod2.webp',
    )
  })
})
