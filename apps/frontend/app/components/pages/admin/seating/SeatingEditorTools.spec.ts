// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { SeatingElementKind } from '@repo/shared/src/api/general/seating/seatingTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import { type DraftPlan, toDraft } from '~/utils/seating/draft'
import SeatingEditorTools from './SeatingEditorTools.vue'

const element = (id: number, x: number, widthCm: number, depthCm: number) => ({
  id,
  kind: SeatingElementKind.TABLE,
  label: '',
  x,
  y: 100,
  widthCm,
  depthCm,
  seats: [],
})

// a table reaches to 1100 cm, and 80 × 180 is the size of 180 × 80 turned
const plan = toDraft({
  id: 5,
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  isActive: false,
  version: 0,
  elements: [
    element(1, 920, 180, 80),
    element(2, 100, 80, 180),
    element(3, 400, 140, 70),
  ],
})

const renderTools = () =>
  renderComponent(SeatingEditorTools, { props: { plan } })

const field = (label: string) =>
  screen.getByLabelText(`pages.seatingEditor.tools.${label}`)

const lastChange = (view: ReturnType<typeof renderTools>) => {
  const changes = view.emitted<[DraftPlan, string[]?]>('change')
  return changes?.[changes.length - 1]
}

describe('SeatingEditorTools', () => {
  it('should show the hall in meters', () => {
    renderTools()

    expect(field('hallWidth')).toHaveValue(12)
    expect(field('hallDepth')).toHaveValue(19.6)
  })

  it('should resize the hall', async () => {
    const view = renderTools()

    await userEvent.clear(field('hallDepth'))
    await userEvent.type(field('hallDepth'), '25.5')

    expect(lastChange(view)).toEqual([
      { ...plan, depthCm: 2550 },
      undefined,
      'hall',
    ])
  })

  it('should refuse a hall that an element does not fit in', async () => {
    const view = renderTools()

    await userEvent.clear(field('hallWidth'))
    await userEvent.type(field('hallWidth'), '10')

    expect(
      await screen.findByText('pages.seatingEditor.tools.hallTooSmall'),
    ).toBeInTheDocument()
    expect(
      (view.emitted<[DraftPlan]>('change') ?? []).map(
        ([changed]) => changed.widthCm,
      ),
    ).not.toContain(1000)
  })

  it('should offer the sizes of the tables in the plan', async () => {
    renderTools()

    expect(
      screen
        .getAllByTestId('table-size-preset')
        .map((chip) => chip.textContent.trim()),
    ).toEqual(['180 × 80', '140 × 70'])

    await userEvent.click(screen.getByText('140 × 70'))

    expect(field('tableWidth')).toHaveValue(140)
    expect(field('tableDepth')).toHaveValue(70)
  })

  it('should add a table of the given size and select it', async () => {
    const view = renderTools()

    await userEvent.clear(field('tableWidth'))
    await userEvent.type(field('tableWidth'), '200')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.seatingEditor.tools.addTable',
      }),
    )

    const [changed, selectedKeys] = lastChange(view)
    const added = changed.elements[3]
    expect(added).toMatchObject({
      kind: SeatingElementKind.TABLE,
      widthCm: 200,
      depthCm: 80,
      seats: [],
    })
    expect(selectedKeys).toEqual([added.key])
  })

  it('should not add a table of a size out of range', async () => {
    const view = renderTools()

    await userEvent.clear(field('tableWidth'))
    await userEvent.type(field('tableWidth'), '5')

    expect(
      screen.getByRole('button', {
        name: 'pages.seatingEditor.tools.addTable',
      }),
    ).toBeDisabled()
    expect(view.emitted('change')).toBeUndefined()
  })

  it.each([
    ['addArea', SeatingElementKind.AREA, 'pages.seatingEditor.tools.newArea'],
    ['addWall', SeatingElementKind.WALL, ''],
  ])('should %s and select it', async (button, kind, label) => {
    const view = renderTools()

    await userEvent.click(
      screen.getByRole('button', {
        name: `pages.seatingEditor.tools.${button}`,
      }),
    )

    const [changed, selectedKeys] = lastChange(view)
    const added = changed.elements[3]
    expect(added).toMatchObject({ kind, label })
    expect(selectedKeys).toEqual([added.key])
  })
})
