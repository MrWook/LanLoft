// @vitest-environment jsdom
import 'vitest-canvas-mock'
import { describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import { Chart, type ChartData } from 'chart.js'
import renderComponent from '~~/tests/utils/renderComponent'
import BarChart from './BarChart.vue'

const chartData: ChartData<'bar'> = {
  labels: ['Counter-Strike 2', 'Doom'],
  datasets: [{ label: 'Players', data: [12, 4] }],
}

const getChart = () =>
  Chart.getChart(screen.getByTestId('chart-bar')) as Chart<'bar'>

describe('BarChart', () => {
  it('should draw the data as bar chart', () => {
    renderComponent(BarChart, { props: { chartData, chartOptions: {} } })

    const chart = getChart()
    expect(chart.getDatasetMeta(0).type).toBe('bar')
    expect(chart.data.labels).toEqual(['Counter-Strike 2', 'Doom'])
    expect(chart.data.datasets).toEqual([
      expect.objectContaining({ label: 'Players', data: [12, 4] }),
    ])
  })

  it('should use the given options', () => {
    renderComponent(BarChart, {
      props: { chartData, chartOptions: { skipNull: true } },
    })

    expect(getChart().options.skipNull).toBe(true)
  })

  it('should show the category and value axes', () => {
    renderComponent(BarChart, { props: { chartData, chartOptions: {} } })

    const { scales } = getChart()
    expect(scales.x.type).toBe('category')
    expect(scales.y.type).toBe('linear')
  })

  it('should redraw when the data changes', async () => {
    const view = renderComponent(BarChart, {
      props: { chartData, chartOptions: {} },
    })

    await view.rerender({
      chartData: {
        labels: ['Quake'],
        datasets: [{ label: 'Players', data: [8] }],
      },
    })

    await waitFor(() => {
      expect(getChart().data.labels).toEqual(['Quake'])
    })
    expect(getChart().data.datasets[0].data).toEqual([8])
  })
})
