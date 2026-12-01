<template>
  <v-card color="card" variant="flat" class="scent-breakdown pa-3">
    <h2 class="text-h6 mb-1">Scent Breakdown</h2>
    <p class="text-caption mb-3">Ingredient grams by scent family · count at bar end</p>

    <div
      ref="viewport"
      class="scent-breakdown-chart"
      :tabindex="breakdown.length ? 0 : undefined"
      role="region"
      aria-label="Scent family chart"
      @mouseleave="clearHighlight"
    >
      <svg
        v-if="breakdown.length"
        :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
        :style="{ minWidth: `${chartWidth}px` }"
        class="scent-breakdown-svg"
        role="img"
        :aria-label="chartDescription"
      >
        <defs>
          <linearGradient :id="earthyGradientId" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" :stop-color="earthyColours[0]" />
            <stop offset="100%" :stop-color="earthyColours[1]" />
          </linearGradient>
        </defs>
        <g v-for="tick in ticks" :key="tick.value" class="scent-chart-tick">
          <line :x1="tick.x" :x2="tick.x" y1="8" :y2="chartHeight - 8" />
        </g>
        <g v-for="bar in bars" :key="bar.family">
          <title>{{ barDescription(bar) }}</title>
          <rect
            :x="bar.x" :y="bar.y" :width="bar.width" :height="bar.height"
            :fill="bar.fill"
            :stroke="bar.isModifier ? modifierStroke : 'none'"
            :stroke-width="bar.isModifier ? 1 : 0"
            vector-effect="non-scaling-stroke" pointer-events="all"
            rx="3" class="scent-chart-bar"
            tabindex="0" :aria-label="barDescription(bar)"
            @mouseenter="highlightBar(bar)" @mouseleave="clearHighlight"
            @focus="highlightBar(bar)" @blur="clearHighlight"
          />
          <text :x="bar.x + bar.width + 8" :y="bar.centre + 4" class="scent-chart-count">{{ bar.count }}</text>
          <text x="4" :y="bar.centre" dominant-baseline="middle" class="scent-chart-family">
            <tspan v-for="(line, index) in bar.label" :key="index" x="4" :dy="index ? 14 : -(bar.label.length - 1) * 7">{{ line }}</tspan>
          </text>
        </g>
      </svg>
      <p v-else class="scent-breakdown-empty text-body-2 text-medium-emphasis">
        {{ items.length ? 'No scent families to display. Ingredients with strength 0 are excluded.' : 'Add ingredients to Selected Ingredients to see their scent families.' }}
      </p>
    </div>

    <p v-if="breakdown.length" class="text-caption text-medium-emphasis mt-2 mb-0">
      Grams account for dilution and stock concentration, including ingredients inside accords.
      Each ingredient contributes to each of its scent families.
      Ingredients with strength 0 are excluded.
      Hover over a bar to highlight its ingredients in Selected Ingredients.
    </p>
    <p v-if="breakdown.length && !breakdown.some(row => row.grams > 0)" class="text-caption text-medium-emphasis mt-2 mb-0">Enter amounts in Selected Ingredients to size the bars.</p>
  </v-card>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch, watchEffect } from "vue"
import { useTheme } from "vuetify"
import { buildScentBreakdown } from "@/utils/scentBreakdown.js"
import { earthyColours, scentFamilyFill } from "@/utils/scentFamilyColours.js"

const props = defineProps({
  items: { type: Array, default: () => [] },
  ingredientMap: { type: Object, default: () => ({}) },
  accordMap: { type: Object, default: () => ({}) },
  active: { type: Boolean, default: true }
})
const emit = defineEmits(["highlight-rows"])
const clearHighlight = () => emit("highlight-rows", [])
const highlightBar = bar => emit("highlight-rows", bar.rowIndices)

const theme = useTheme()
const modifierStroke = computed(() => theme.global.current.value.dark ? "#ffffff" : "#000000")
const earthyGradientId = `scent-earthy-${useId()}`
const familyFill = family => scentFamilyFill(family, earthyGradientId)

const breakdown = shallowRef([])
// Keep the last drawing during the closing animation; avoid recalculating while hidden.
watchEffect(() => {
  if (props.active) breakdown.value = buildScentBreakdown(props.items, {
    ingredientMap: props.ingredientMap,
    accordMap: props.accordMap,
    includeRowIndices: true,
    includeGrams: true
  })
})
watch([breakdown, () => props.active], clearHighlight)

const viewport = ref(null)
const viewportWidth = ref(300)
let resizeObserver
onMounted(() => {
  resizeObserver = new ResizeObserver(entries => {
    const width = entries[0]?.contentRect.width
    if (width > 0) viewportWidth.value = Math.floor(width)
  })
  resizeObserver.observe(viewport.value)
})
onBeforeUnmount(() => { resizeObserver?.disconnect(); clearHighlight() })

const chartWidth = computed(() => Math.max(240, viewportWidth.value))
const chartHeight = computed(() => Math.max(60, breakdown.value.length * 36 + 24))
const labelWidth = computed(() => Math.min(126, Math.max(76, ...breakdown.value.map(row => row.family.length * 6 + 12))))
const plotStart = computed(() => labelWidth.value + 8)
const plotWidth = computed(() => Math.max(32, chartWidth.value - plotStart.value - Math.max(30, ...breakdown.value.map(row => String(row.count).length * 7 + 12))))
const scale = computed(() => {
  const maximum = Math.max(0, ...breakdown.value.map(row => row.grams)) || 1
  const target = maximum / 5
  const power = 10 ** Math.floor(Math.log10(target))
  const step = [1, 2, 5, 10].find(value => value * power >= target) * power
  return { step, maximum: Math.ceil(maximum / step) * step }
})
const ticks = computed(() => Array.from({ length: Math.round(scale.value.maximum / scale.value.step) + 1 }, (_, index) => {
  const value = index * scale.value.step
  return { value, x: plotStart.value + value / scale.value.maximum * plotWidth.value }
}))

function wrapLabel(value) {
  const length = Math.floor((labelWidth.value - 12) / 6)
  const parts = value.split(/\s+/).flatMap(word => word.match(new RegExp(`.{1,${length}}`, "g")) || [])
  const lines = []
  for (const part of parts) {
    if (lines.length && `${lines.at(-1)} ${part}`.length <= length) lines[lines.length - 1] += ` ${part}`
    else lines.push(part)
  }
  return lines.length > 2 ? [lines[0], `${lines[1].slice(0, length - 1)}…`] : lines
}

const bars = computed(() => {
  return breakdown.value.map((row, index) => {
    const centre = 30 + index * 36
    return {
      ...row, centre, x: plotStart.value, y: centre - 11,
      width: row.grams / scale.value.maximum * plotWidth.value, height: 22,
      fill: familyFill(row.family), isModifier: row.family.trim().toLowerCase() === "modifier",
      label: wrapLabel(row.family)
    }
  })
})
function formatGrams(value) {
  return Number(value.toPrecision(5)).toString()
}
function barDescription(bar) {
  return `${bar.family}: ${formatGrams(bar.grams)} g; ${bar.count} ${bar.count === 1 ? 'ingredient' : 'ingredients'}`
}
const chartDescription = computed(() => `Scent Breakdown. Bar length represents ingredient grams; end labels are ingredient counts. ${breakdown.value.map(barDescription).join('; ')}.`)
</script>

<style scoped>
.scent-breakdown {
  min-width: 0;
  min-height: 100%;
}
.scent-breakdown-chart {
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: thin;
}
.scent-breakdown-chart:focus-visible {
  outline: 2px solid rgb(var(--v-theme-btnActive, 71, 74, 19));
  outline-offset: -2px;
}
.scent-breakdown-svg {
  display: block;
  width: 100%;
  height: auto;
  color: rgb(var(--v-theme-on-surface));
}
.scent-chart-tick line {
  stroke: currentColor;
  stroke-opacity: 0.14;
}
.scent-chart-family {
  fill: currentColor;
  font-size: 11px;
}
.scent-chart-count {
  fill: currentColor;
  font-size: 12px;
  font-weight: 600;
}
.scent-chart-bar:hover { opacity: 0.8; }
.scent-chart-bar:focus-visible { outline: 1px solid currentColor; outline-offset: 2px; }
.scent-breakdown-empty {
  padding-block: 24px;
  margin: 0;
}
</style>
