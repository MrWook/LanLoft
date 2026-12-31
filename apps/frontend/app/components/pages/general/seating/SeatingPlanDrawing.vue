<template>
  <svg
    class="seating-plan"
    :viewBox="shownViewBox"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    :aria-label="plan.name"
  >
    <rect
      class="seating-plan__hall"
      x="0"
      y="0"
      :width="plan.widthCm"
      :height="plan.depthCm"
    />
    <g
      v-for="element in plan.elements"
      :key="element.key"
      class="element"
      :class="[
        `element--${element.kind}`,
        { 'element--selected': selectedKeys.includes(element.key) },
      ]"
      :data-testid="`element-${element.key}`"
      @pointerdown="$emit('elementPointerdown', element.key, $event)"
    >
      <rect
        :x="element.x"
        :y="element.y"
        :width="element.widthCm"
        :height="element.depthCm"
      />
      <text
        v-if="element.kind === SeatingElementKind.AREA && element.label"
        class="element__label"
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
      :key="seat.key"
      class="seat"
      :class="{
        'seat--free': !seat.occupant,
        'seat--taken': !!seat.occupant,
        'seat--own': !!seat.occupant && seat.occupant.id === ownUserId,
        'seat--highlighted': seat.key === highlightedSeatKey,
        'seat--selected': selectedKeys.includes(seat.key),
      }"
      :data-testid="`seat-${seat.label}`"
      role="button"
      tabindex="0"
      :aria-label="
        seat.occupant
          ? $t('pages.seating.seatTaken', {
              label: seat.label,
              name: occupantName(seat.occupant),
            })
          : $t('pages.seating.seatFree', { label: seat.label })
      "
      @click="$emit('seatClick', seat.key, $event.currentTarget as SVGElement)"
      @keydown.enter.prevent="
        $emit('seatClick', seat.key, $event.currentTarget as SVGElement)
      "
      @keydown.space.prevent="
        $emit('seatClick', seat.key, $event.currentTarget as SVGElement)
      "
    >
      <template v-if="seat.mark">
        <rect
          class="seat__mark"
          :class="`seat__mark--${seat.mark.state}`"
          :x="seat.center.x - CHAIR_SIZE_CM / 2 - MARK_GAP_CM"
          :y="seat.center.y - CHAIR_SIZE_CM / 2 - MARK_GAP_CM"
          :width="CHAIR_SIZE_CM + 2 * MARK_GAP_CM"
          :height="CHAIR_SIZE_CM + 2 * MARK_GAP_CM"
          rx="12"
          :data-testid="`seat-mark-${seat.label}`"
          :data-state="seat.mark.state"
        />
        <text
          v-if="seat.mark.count > 1"
          class="seat__mark-count"
          :class="`seat__mark-count--${seat.mark.state}`"
          :x="seat.center.x + CHAIR_SIZE_CM / 2 + MARK_GAP_CM"
          :y="seat.center.y - CHAIR_SIZE_CM / 2 - MARK_GAP_CM"
          text-anchor="middle"
          dominant-baseline="central"
          :data-testid="`seat-mark-count-${seat.label}`"
        >
          {{ seat.mark.count }}
        </text>
      </template>
      <rect
        class="seat__chair"
        :x="seat.center.x - CHAIR_SIZE_CM / 2"
        :y="seat.center.y - CHAIR_SIZE_CM / 2"
        :width="CHAIR_SIZE_CM"
        :height="CHAIR_SIZE_CM"
        rx="8"
      />
      <text
        class="seat__label"
        :x="seat.center.x"
        :y="seat.center.y"
        text-anchor="middle"
        dominant-baseline="central"
      >
        {{ seat.label }}
      </text>
      <text
        v-if="showNames && seat.occupant"
        class="seat__name"
        v-bind="seat.namePlacement"
      >
        {{ shorten(occupantName(seat.occupant)) }}
      </text>
    </g>
  </svg>
</template>

<script lang="ts" setup>
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import {
  occupantName,
  type DraftPlan,
  type DraftSeat,
} from '~/utils/seating/draft'
import type { SeatMark } from '~/utils/helpDeskSeatMarks'
import {
  CHAIR_SIZE_CM,
  planBounds,
  seatCenter,
  seatCountsBySide,
} from '~/utils/seating/geometry'

interface Props {
  plan: DraftPlan
  highlightedSeatKey?: string | null
  ownUserId?: number | null
  // keys of elements (in the editor) or seats
  selectedKeys?: string[]
  showNames?: boolean
  // the help requests of the seats by seat key, none on the pages that don't show them
  marks?: Partial<Record<string, SeatMark>>
  // the part of the plan to show, e.g. while zoomed in; the whole plan without
  viewBox?: string | null
}

const props = withDefaults(defineProps<Props>(), {
  highlightedSeatKey: null,
  ownUserId: null,
  selectedKeys: () => [],
  showNames: true,
  marks: undefined,
  viewBox: null,
})
defineEmits<{
  seatClick: [seatKey: string, anchor: SVGElement]
  elementPointerdown: [elementKey: string, event: PointerEvent]
}>()

const NAME_GAP_CM = 6
const MARK_GAP_CM = 8
const NAME_MAX_LENGTH = 14

const shownViewBox = computed(() => {
  if (props.viewBox) {
    return props.viewBox
  }
  const { x, y, width, height } = planBounds(props.plan)
  return `${x} ${y} ${width} ${height}`
})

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
    return element.seats.map((seat: DraftSeat) => {
      const center = seatCenter(
        element,
        seat.side,
        seat.position,
        counts[seat.side],
      )
      return {
        ...seat,
        center,
        mark: props.marks?.[seat.key],
        namePlacement: namePlacementOf(seat.side, center),
      }
    })
  }),
)

const shorten = (name: string) =>
  name.length > NAME_MAX_LENGTH
    ? `${name.slice(0, NAME_MAX_LENGTH - 1)}…`
    : name
</script>

<style lang="scss" scoped>
.seating-plan {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  user-select: none;
  font-family: inherit;
}

.seating-plan__hall {
  fill: rgb(var(--v-theme-surface));
  stroke: rgba(var(--v-theme-on-surface), 0.38);
  stroke-width: 4;
}

.element--table rect {
  fill: rgba(var(--v-theme-on-surface), 0.14);
  stroke: rgba(var(--v-theme-on-surface), 0.45);
  stroke-width: 2;
}

.element--area rect {
  fill: rgba(var(--v-theme-primary), 0.08);
  stroke: rgba(var(--v-theme-primary), 0.35);
  stroke-width: 2;
  stroke-dasharray: 10 6;
}

.element--wall rect {
  fill: rgba(var(--v-theme-on-surface), 0.72);
}

.element__label {
  fill: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 40px;
  font-weight: 500;
  pointer-events: none;
}

.element--selected rect {
  stroke: rgb(var(--v-theme-primary));
  stroke-width: 6;
  stroke-dasharray: none;
}

.seat {
  cursor: pointer;
  outline: none;
}

.seat__chair {
  stroke-width: 3;
}

// The ring is a stroke around the chair, so it leaves the fill of an own or taken seat alone.
.seat__mark {
  fill: none;
  stroke-width: 6;
  pointer-events: none;
}

.seat__mark--untaken {
  stroke: rgb(var(--v-theme-error));
}

.seat__mark--claimed {
  stroke: rgb(var(--v-theme-warning));
}

.seat__mark-count {
  font-size: 22px;
  font-weight: 700;
  pointer-events: none;
}

.seat__mark-count--untaken {
  fill: rgb(var(--v-theme-error));
}

.seat__mark-count--claimed {
  fill: rgb(var(--v-theme-warning));
}

.seat__label {
  font-size: 22px;
  font-weight: 600;
  pointer-events: none;
}

.seat__name {
  fill: rgb(var(--v-theme-on-surface));
  font-size: 20px;
  pointer-events: none;
}

.seat--free {
  .seat__chair {
    fill: rgba(var(--v-theme-success), 0.14);
    stroke: rgb(var(--v-theme-success));
  }

  .seat__label {
    fill: rgb(var(--v-theme-success));
  }
}

.seat--taken {
  .seat__chair {
    fill: rgb(var(--v-theme-primary));
    stroke: rgb(var(--v-theme-primary));
  }

  .seat__label {
    fill: rgb(var(--v-theme-on-primary));
  }
}

.seat--own {
  .seat__chair {
    fill: rgb(var(--v-theme-secondary));
    stroke: rgb(var(--v-theme-secondary));
  }

  .seat__label {
    fill: rgb(var(--v-theme-on-secondary));
  }

  .seat__name {
    font-weight: 700;
  }
}

// The found seat and the keyboard focus look different, so tabbing through the plan never hides which seat a search
// found. Neither uses the yellow of a taken seat.
.seat--highlighted .seat__chair {
  stroke: rgb(var(--v-theme-info));
  stroke-width: 10;
}

.seat:focus-visible {
  outline: none;
}

.seat:focus-visible .seat__chair {
  stroke: rgb(var(--v-theme-on-surface));
  stroke-width: 6;
  stroke-dasharray: 12 8;
}

.seat--highlighted .seat__chair {
  animation: seat-highlight 1.2s ease-in-out infinite alternate;
}

.seat--selected .seat__chair {
  stroke: rgb(var(--v-theme-primary));
  stroke-width: 8;
}

@keyframes seat-highlight {
  from {
    stroke-width: 6;
  }
  to {
    stroke-width: 16;
  }
}

@media (prefers-reduced-motion: reduce) {
  .seat--highlighted .seat__chair {
    animation: none;
  }
}
</style>
