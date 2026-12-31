import { type APIRequestContext, expect, type Page } from '@playwright/test'
import { apiUrl } from './api'

// What the save route of a plan takes, see editSeatingPlan.schema.ts of packages/shared
export interface LayoutSeat {
  side: 'top' | 'right' | 'bottom' | 'left'
  position: number
  label: string
}

export interface LayoutElement {
  kind: 'table' | 'area' | 'wall'
  label: string
  x: number
  y: number
  widthCm: number
  depthCm: number
  seats: LayoutSeat[]
}

interface SeatingPlanSummary {
  id: number
  name: string
  isActive: boolean
}

// A plan of a 12 × 19.6 m hall with the given layout, not active yet
export const createSeatingPlan = async (
  request: APIRequestContext,
  name: string,
  layout: LayoutElement[],
) => {
  const hall = { widthCm: 1200, depthCm: 1960 }
  const response = await request.post(apiUrl('/admin/seating'), {
    data: { name, ...hall },
  })
  expect(response.status()).toBe(200)
  const { id } = (await response.json()) as { id: number }

  const saveResponse = await request.put(apiUrl(`/admin/seating/${id}`), {
    // the plan was just created, so no layout save came in before this one
    data: {
      version: 0,
      name,
      ...hall,
      elements: layout,
      confirmedRemovals: [],
    },
  })
  expect(saveResponse.status()).toBe(200)
  return id
}

export const activeSeatingPlanId = async (request: APIRequestContext) => {
  const response = await request.get(apiUrl('/admin/seating'))
  expect(response.status()).toBe(200)
  const plans = (await response.json()) as SeatingPlanSummary[]
  return plans.find((plan) => plan.isActive)?.id ?? null
}

// Every seat of the plan is free afterwards
export const activateSeatingPlan = async (
  request: APIRequestContext,
  id: number,
) => {
  const response = await request.post(apiUrl(`/admin/seating/${id}/activate`))
  expect(response.status()).toBe(200)
}

// A chair on the drawing by its label, its accessible name says whether it is free or who sits on it
export const seatButton = (page: Page, label: string) =>
  page.getByTestId(`seat-${label}`)
