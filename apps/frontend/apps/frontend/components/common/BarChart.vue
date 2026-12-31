<template>
  <Bar :data="chartData" :options="chartOptions" data-testid="chart-bar" />
</template>

<script lang="ts" setup>
import { Bar } from 'vue-chartjs'
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
} from 'chart.js'
import type { ChartData, ChartOptions } from 'chart.js'

export interface Props {
  chartData: ChartData<'bar'>
  chartOptions: ChartOptions
}

defineProps<Props>()

ChartJS.register(Title, Tooltip, Legend, BarElement, CategoryScale, LinearScale)
</script>
