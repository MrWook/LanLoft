import { describe, expect, it } from 'vitest'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import { newKey, toDraft } from './draft'

describe('toDraft', () => {
  it('should keep the ids, key every element and seat by its id and copy the occupants', () => {
    expect(
      toDraft({
        id: 1,
        name: 'Halle',
        widthCm: 1200,
        depthCm: 1960,
        isActive: true,
        version: 0,
        elements: [
          {
            id: 7,
            kind: SeatingElementKind.TABLE,
            label: '',
            x: 100,
            y: 200,
            widthCm: 80,
            depthCm: 180,
            seats: [
              {
                id: 12,
                side: SeatingSide.LEFT,
                position: 0,
                label: '1',
                occupant: {
                  id: 4,
                  username: 'anna',
                  nickname: null,
                  clanTag: null,
                },
              },
            ],
          },
        ],
      }),
    ).toEqual({
      name: 'Halle',
      widthCm: 1200,
      depthCm: 1960,
      elements: [
        {
          id: 7,
          key: 'e7',
          kind: SeatingElementKind.TABLE,
          label: '',
          x: 100,
          y: 200,
          widthCm: 80,
          depthCm: 180,
          seats: [
            {
              id: 12,
              key: 's12',
              side: SeatingSide.LEFT,
              position: 0,
              label: '1',
              occupant: {
                id: 4,
                username: 'anna',
                nickname: null,
                clanTag: null,
              },
            },
          ],
        },
      ],
    })
  })
})

describe('newKey', () => {
  it('should give a new key on every call, never one of a stored id', () => {
    const keys = [newKey('e'), newKey('e'), newKey('s')]

    expect(new Set(keys).size).toBe(3)
    expect(keys.every((key) => !/^[es]\d+$/.test(key))).toBe(true)
  })
})
