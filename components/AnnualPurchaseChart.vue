<template>
  <figure class="annual-purchase-chart" :class="{ 'is-compact': compact }">
    <figcaption :style="{ paddingLeft: `${left / width * 100}%`, paddingRight: `${right / width * 100}%` }">
      <strong>{{ title || year }}</strong>
      <span>Monthly order total (AUD)</span>
    </figcaption>
    <svg :viewBox="`0 0 ${width} ${height}`" role="img" :aria-labelledby="`${chartId}-title ${chartId}-description`">
      <title :id="`${chartId}-title`">{{ title || year }} monthly purchases in {{ appCurrency }}</title>
      <desc :id="`${chartId}-description`">{{ description }}</desc>
      <g v-for="tick in yTicks" :key="tick.value" :class="tick.major ? 'major-tick' : 'minor-tick'">
        <line :x1="left" :x2="width - right" :y1="tick.y" :y2="tick.y" class="grid-line" />
        <line :x1="left - (tick.major ? 7 : 4)" :x2="left" :y1="tick.y" :y2="tick.y" class="axis-tick" />
        <text v-if="tick.major" :x="left - 12" :y="tick.y + 5" text-anchor="end">{{ axisMoney(tick.value) }}</text>
      </g>
      <line :x1="left" :x2="left" :y1="top" :y2="height - bottom" class="axis-line" />
      <line :x1="left" :x2="width - right" :y1="height - bottom" :y2="height - bottom" class="axis-line" />
      <g v-for="point in points" :key="point.month" class="month-tick">
        <line :x1="point.x" :x2="point.x" :y1="height - bottom" :y2="height - bottom + 6" class="axis-tick" />
        <text :x="point.x" :y="height - bottom + 25" text-anchor="middle">{{ point.month }}</text>
      </g>
      <polyline :points="linePoints" class="order-line" />
      <circle v-for="point in points" :key="`point-${point.month}`" :cx="point.x" :cy="point.y" r="3.5" class="order-point">
        <title>{{ point.month }} {{ point.year }}: {{ money(point.value) }}</title>
      </circle>
    </svg>
  </figure>
</template>

<script setup>
import { useGeneralSettings } from "~/composables/useGeneralSettings.js"
const { appCurrency, reportAmount } = useGeneralSettings()
import { computed, useId } from "vue"

const props = defineProps({
  year: { type: Number, required: true },
  title: { type: String, default: "" },
  values: { type: Array, default: () => [] },
  maxValue: { type: Number, default: 0 },
  compact: { type: Boolean, default: false },
  startMonth: { type: Number, default: 0 }
})
const chartId = `${useId()}-annual-purchases`
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const monthStart = computed(() => Number.isInteger(props.startMonth) && props.startMonth >= 0 && props.startMonth < 12 ? props.startMonth : 0)
const months = computed(() => Array.from({ length: 12 }, (_, index) => monthNames[(monthStart.value + index) % 12]))
const width = props.compact ? 320 : 560, height = props.compact ? 180 : 320
const left = props.compact ? 72 : 88, right = props.compact ? 10 : 20, top = props.compact ? 12 : 16, bottom = props.compact ? 30 : 44
const plotWidth = width - left - right
const plotHeight = height - top - bottom
const majorStep = 25_000, minorStep = 5_000
const finiteAmount = value => Math.max(0, reportAmount(value) ?? 0)
const amounts = computed(() => months.value.map((_, index) => finiteAmount(props.values[index])))
const yMaximum = computed(() => {
  const largest = Math.max(finiteAmount(props.maxValue), ...amounts.value)
  return Math.max(majorStep, Math.ceil(largest / majorStep) * majorStep)
})
const yPosition = value => top + plotHeight * (1 - value / yMaximum.value)
const yTicks = computed(() => {
  // Bound SVG size for unusually large or damaged imported order values.
  const count = Math.min(2_000, Math.round(yMaximum.value / minorStep) + 1)
  return Array.from({ length: count }, (_, index) => {
    const value = index * minorStep
    return { value, y: yPosition(value), major: value % majorStep === 0 }
  })
})
const points = computed(() => amounts.value.map((value, index) => ({
  month: months.value[index], year: props.year + Math.floor((monthStart.value + index) / 12), value,
  x: left + plotWidth * index / (months.value.length - 1), y: yPosition(value)
})))
const linePoints = computed(() => points.value.map(point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(" "))
const money = value => new Intl.NumberFormat("en-AU", { style: "currency", currency: appCurrency.value, currencyDisplay: "code" }).format(value)
const axisMoney = value => new Intl.NumberFormat("en-AU", { style: "currency", currency: appCurrency.value, maximumFractionDigits: 0 }).format(value)
const description = computed(() => `Monthly totals including shipping. Major y-axis ticks are ${appCurrency.value} 25,000; minor ticks are ${appCurrency.value} 5,000. ${points.value.map(point => `${point.month}: ${money(point.value)}`).join("; ")}.`)
</script>

<style scoped>
.annual-purchase-chart { min-width: 0; margin: 0; padding: 16px 10px 8px; border: 1px solid rgba(var(--v-theme-on-surface), 0.12); border-radius: 4px; }
figcaption { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 3px; padding: 0 6px 10px; }
figcaption strong { font-size: 0.95rem; font-weight: 600; }
figcaption span { font-size: 0.75rem; opacity: 0.7; }
svg { display: block; width: 100%; height: auto; overflow: visible; color: inherit; font-family: inherit; font-size: 14px; }
text { fill: currentColor; }
.grid-line, .axis-line, .axis-tick { stroke: currentColor; fill: none; }
.minor-tick .grid-line { opacity: 0.1; stroke-dasharray: 3 4; }
.major-tick .grid-line { opacity: 0.25; }
.axis-line, .axis-tick { opacity: 0.5; }
.major-tick text, .month-tick text { font-size: 14px; }
.order-line { fill: none; stroke: rgb(var(--v-theme-btnConfirm)); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.order-point { fill: rgb(var(--v-theme-btnConfirm)); }
.annual-purchase-chart.is-compact { padding: 0; border: 0; }
.is-compact figcaption { padding: 0 0 4px; }
.is-compact figcaption strong { font-size: 0.78rem; }
.is-compact figcaption span { display: none; }
.is-compact svg, .is-compact .major-tick text, .is-compact .month-tick text { font-size: 11px; }
</style>
