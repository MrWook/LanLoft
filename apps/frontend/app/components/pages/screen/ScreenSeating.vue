<template>
  <section class="screen-seating">
    <h2 class="screen-seating__label">{{ $t('pages.screen.seating') }}</h2>
    <svg
      class="screen-seating__plan"
      :viewBox="viewBox"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      :aria-label="plan.name"
    >
      <rect
        class="screen-seating__hall"
        x="0"
        y="0"
        :width="plan.widthCm"
        :height="plan.depthCm"
      />
      <g
        v-for="element in plan.elements"
        :key="element.id"
        :class="`screen-element screen-element--${element.kind}`"
      >
        <rect
          :x="element.x"
          :y="element.y"
          :width="element.widthCm"
          :height="element.depthCm"
        />
        <text
          v-if="element.kind === SeatingElementKind.AREA && element.label"
          class="screen-element__label"
          :x="element.x + element.widthCm / 2"
          :y="element.y + element.depthCm / 2"
          text-anchor="middle"
          dominant-baseline="central"
        >
          {{ element.label }}
        </text>
      </g>
      <g
        v-for="seat in seats"
        :key="seat.id"
        class="screen-seat"
        :class="seat.occupant ? 'screen-seat--taken' : 'screen-seat--free'"
        data-testid="screen-seating-seat"
      >
        <rect
          class="screen-seat__chair"
          :x="seat.center.x - CHAIR_SIZE_CM / 2"
          :y="seat.center.y - CHAIR_SIZE_CM / 2"
          :width="CHAIR_SIZE_CM"
          :height="CHAIR_SIZE_CM"
          rx="8"
        />
        <text
          class="screen-seat__number"
          :x="seat.center.x"
          :y="seat.center.y"
          text-anchor="middle"
          dominant-baseline="central"
        >
          {{ seat.label }}
        </text>
        <text
          v-if="seat.occupant"
          class="screen-seat__name"
          data-testid="screen-seating-name"
          v-bind="seat.namePlacement"
        >
          {{ occupantText(seat.occupant) }}
        </text>
      </g>
    </svg>
  </section>
</template>

<script lang="ts" setup>
import type {
  SeatingOccupant,
  SeatingPlanEntry,
} from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import { occupantName } from '~/utils/seating/draft'
import {
  CHAIR_SIZE_CM,
  planBounds,
  seatCenter,
  seatCountsBySide,
} from '~/utils/seating/geometry'

interface Props {
  plan: SeatingPlanEntry
}

const props = defineProps<Props>()

const NAME_GAP_CM = 6
// An SVG text cannot be cut off by the browser, so the line is shortened by characters. The tag stays whole, the
// name gives way, but keeps a few letters.
const TEXT_MAX_LENGTH = 22
const NAME_MIN_LENGTH = 4

const viewBox = computed(() => {
  const { x, y, width, height } = planBounds(props.plan)
  return `${x} ${y} ${width} ${height}`
})

const occupantText = (occupant: SeatingOccupant) => {
  const prefix = occupant.clanTag ? `[${occupant.clanTag}] ` : ''
  const room = Math.max(NAME_MIN_LENGTH, TEXT_MAX_LENGTH - prefix.length)
  const fullName = occupantName(occupant)
  const name =
    fullName.length > room ? `${fullName.slice(0, room - 1)}…` : fullName
  return `${prefix}${name}`
}

// The name sits next to the chair, away from its table
const namePlacementOf = (
  side: SeatingSide,
  center: { x: number; y: number },
) => {
  const offset = CHAIR_SIZE_CM / 2 + NAME_GAP_CM
  switch (side) {
    case SeatingSide.LEFT:
      return {
        'x': center.x - offset,
        'y': center.y,
        'text-anchor': 'end',
        'dominant-baseline': 'central',
      }
    case SeatingSide.RIGHT:
      return {
        'x': center.x + offset,
        'y': center.y,
        'text-anchor': 'start',
        'dominant-baseline': 'central',
      }
    case SeatingSide.TOP:
      return {
        'x': center.x,
        'y': center.y - offset,
        'text-anchor': 'middle',
        'dominant-baseline': 'auto',
      }
    case SeatingSide.BOTTOM:
      return {
        'x': center.x,
        'y': center.y + offset,
        'text-anchor': 'middle',
        'dominant-baseline': 'hanging',
      }
  }
}

const seats = computed(() =>
  props.plan.elements.flatMap((element) => {
    const counts = seatCountsBySide(element.seats)
    return element.seats.map((seat) => {
      const center = seatCenter(
        element,
        seat.side,
        seat.position,
        counts[seat.side],
      )
      return {
        ...seat,
        center,
        namePlacement: namePlacementOf(seat.side, center),
      }
    })
  }),
)
</script>

<style lang="scss" scoped>
.screen-seating {
  display: flex;
  flex-direction: column;
  gap: 2vh;
  width: 100%;
  height: 100%;
}

.screen-seating__label {
  margin: 0;
  color: rgb(var(--v-theme-dim));
  font-size: max(1rem, min(1.8vw, 3.2vh));
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.screen-seating__plan {
  flex: 1;
  min-height: 0;
  width: 100%;
  overflow: visible;
  font-family: inherit;
}

.screen-seating__hall {
  fill: rgb(var(--v-theme-surface));
  stroke: rgba(var(--v-theme-on-surface), 0.38);
  stroke-width: 4;
}

.screen-element--table rect {
  fill: rgba(var(--v-theme-on-surface), 0.14);
  stroke: rgba(var(--v-theme-on-surface), 0.45);
  stroke-width: 2;
}

.screen-element--area rect {
  fill: rgba(var(--v-theme-primary), 0.08);
  stroke: rgba(var(--v-theme-primary), 0.35);
  stroke-width: 2;
  stroke-dasharray: 10 6;
}

.screen-element--wall rect {
  fill: rgba(var(--v-theme-on-surface), 0.72);
}

.screen-element__label {
  fill: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 40px;
  font-weight: 500;
}

.screen-seat__chair {
  stroke-width: 3;
}

.screen-seat__number {
  font-size: 22px;
  font-weight: 600;
}

.screen-seat__name {
  fill: rgb(var(--v-theme-on-surface));
  font-size: 22px;
  font-weight: 600;
}

.screen-seat--free {
  .screen-seat__chair {
    fill: rgba(var(--v-theme-success), 0.14);
    stroke: rgb(var(--v-theme-success));
  }

  .screen-seat__number {
    fill: rgb(var(--v-theme-success));
  }
}

.screen-seat--taken {
  .screen-seat__chair {
    fill: rgb(var(--v-theme-primary));
    stroke: rgb(var(--v-theme-primary));
  }

  .screen-seat__number {
    fill: rgb(var(--v-theme-on-primary));
  }
}
</style>
