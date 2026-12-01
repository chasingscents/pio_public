<template>
  <v-card color="card" variant="flat" class="strength-timeline pa-3">
    <h2 class="text-h6 mb-1">Strength over Time</h2>
    <p class="text-caption mb-2">Scent families · Strength × % of the full formula</p>
    <v-checkbox
      v-model="estimateDecay"
      label="Estimate decay using tenacity"
      density="compact" hide-details
      class="strength-estimate-toggle mb-2"
    />
    <p class="text-caption text-medium-emphasis mb-3">
      {{ estimateDecay ? 'Linear estimate to zero at each ingredient’s tenacity.' : 'Constant strength until each ingredient’s tenacity.' }}
      Top five families by initial weighted strength. Other stays at the bottom; stronger named families are stacked above weaker ones.
    </p>

    <div ref="viewport" class="strength-timeline-chart" role="region" aria-label="Scent family strength chart, zero to twenty hours in two-hour steps" tabindex="0" @mouseleave="clearHighlight">
      <svg :viewBox="`0 0 ${chartWidth} 288`" :style="{ minWidth: `${chartWidth}px` }" role="img" :aria-label="chartDescription">
        <defs>
          <linearGradient :id="earthyGradientId" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" :stop-color="earthyColours[0]" />
            <stop offset="100%" :stop-color="earthyColours[1]" />
          </linearGradient>
        </defs>
        <g v-for="tick in yTicks" :key="`y-${tick.value}`" class="strength-grid">
          <line x1="56" :x2="chartWidth - 16" :y1="tick.y" :y2="tick.y" />
          <text x="48" :y="tick.y + 4" text-anchor="end">{{ formatScore(tick.value) }}</text>
        </g>
        <g v-for="bar in bars" :key="bar.hour" class="strength-hour">
          <line :x1="bar.x" :x2="bar.x" y1="240" y2="244" class="strength-hour-tick" />
          <text :x="bar.x" y="258" text-anchor="middle" class="strength-hour-label">{{ bar.hour }}h</text>
          <rect
            v-for="segment in bar.segments" :key="segment.key"
            :x="bar.x - barWidth / 2" :y="y(segment.top)"
            :width="barWidth" :height="segment.value / scale.maximum * 216"
            :fill="familyFill(segment.family)"
            :stroke="segment.key === 'modifier' ? modifierStroke : 'none'"
            :stroke-width="segment.key === 'modifier' ? 1 : 0"
            vector-effect="non-scaling-stroke" pointer-events="all" class="strength-segment"
            tabindex="0" :aria-label="segmentDescription(segment, bar.hour)"
            @mouseenter="highlightSegment(segment)" @mouseleave="clearHighlight"
            @focus="highlightSegment(segment)" @blur="clearHighlight"
          ><title>{{ segmentDescription(segment, bar.hour) }}</title></rect>
          <text :x="bar.x" :y="y(bar.total) - 6" text-anchor="middle" class="strength-total">{{ formatScore(bar.total) }}</text>
        </g>
        <text :x="56 + (chartWidth - 72) / 2" y="281" text-anchor="middle" class="strength-axis-title">Time (hours)</text>
        <text transform="translate(13 132) rotate(-90)" text-anchor="middle" class="strength-axis-title">Strength × share</text>
      </svg>
    </div>

    <p v-if="!timeline.series.length" class="text-body-2 text-medium-emphasis mt-3 mb-0">{{ items.length ? 'No scented ingredients to display. Ingredients with strength 0 are excluded.' : 'Add ingredients to Selected Ingredients to see their scent families over time.' }}</p>
    <p v-else-if="!timeline.totalGrams" class="text-caption text-medium-emphasis mt-2 mb-0">Enter amounts in Selected Ingredients to calculate formula percentages.</p>
    <template v-if="timeline.series.length">
      <p class="text-caption text-medium-emphasis mt-3 mb-2">Click a family to show or hide it. Hover over a segment to highlight its ingredients in Selected Ingredients.</p>
      <div class="strength-legend">
        <button
          v-for="family in hourly.families" :key="family.key" type="button"
          class="strength-legend-item" :class="{ 'is-hidden': hidden.has(family.key) }"
          :disabled="!family.hasRating"
          :aria-pressed="family.hasRating ? !hidden.has(family.key) : undefined"
          :title="`${family.family}: ${formatScore(family.initial)} initial strength${family.members ? `; includes ${family.members.join(', ')}` : ''}`"
          @click="toggleFamily(family.key)"
        >
          <span class="strength-legend-swatch" :style="{ background: scentFamilyCssFill(family.family), borderColor: family.key === 'modifier' ? modifierStroke : 'transparent' }" aria-hidden="true" />
          <span class="strength-legend-name">{{ family.family }}</span>
          <span v-if="!family.hasRating" class="strength-legend-value">-</span>
        </button>
      </div>
      <p class="text-caption text-medium-emphasis mt-3 mb-0">Multi-family ingredients share their contribution equally. Missing scent families appear as Uncategorised.</p>
    </template>
    <details v-if="missingData.length" class="strength-missing text-caption mt-3">
      <summary>{{ missingData.length }} ingredient(s) have missing strength or tenacity</summary>
      <p class="text-medium-emphasis mt-2 mb-1">Missing strength is excluded. Missing tenacity is shown at 0h only.</p>
      <ul>
        <li v-for="ingredient in missingData" :key="ingredient.id">
          {{ ingredient.name }}<template v-if="ingredient.supplier"> - {{ ingredient.supplier }}</template>:
          {{ ingredient.strength == null ? 'strength missing' : '' }}{{ ingredient.strength == null && ingredient.missingTenacity ? '; ' : '' }}{{ ingredient.missingTenacity ? 'tenacity missing' : '' }}.
        </li>
      </ul>
    </details>
    <p v-for="issue in timeline.issues" :key="issue" class="text-caption text-medium-emphasis mt-2 mb-0">{{ issue }}</p>
    <p v-if="timeline.series.length" class="text-caption text-medium-emphasis mt-3 mb-0">Formula share includes stock concentration and selected dilution. Repeated entries of the same ingredient are combined.</p>
  </v-card>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch, watchEffect } from "vue"
import { useTheme } from "vuetify"
import { buildHourlyScentStacks, buildStrengthTimeline } from "@/utils/strengthTimeline.js"
import { earthyColours, scentFamilyCssFill, scentFamilyFill } from "@/utils/scentFamilyColours.js"

const props = defineProps({
  items: { type: Array, default: () => [] },
  ingredientMap: { type: Object, default: () => ({}) },
  accordMap: { type: Object, default: () => ({}) },
  active: { type: Boolean, default: true }
})
const emit = defineEmits(["highlight-rows"])
const clearHighlight = () => emit("highlight-rows", [])
const highlightSegment = segment => emit("highlight-rows", segment.rowIndices)
const estimateDecay = ref(true)
const timeline = shallowRef({ totalGrams: 0, series: [], durationHours: 20, issues: [] })
// Retain the drawing during closing transitions, without rebuilding hidden data.
watchEffect(() => {
  if (props.active) timeline.value = buildStrengthTimeline(props.items, {
    ingredientMap: props.ingredientMap, accordMap: props.accordMap,
    estimateDecay: estimateDecay.value
  })
})
const theme = useTheme()
const modifierStroke = computed(() => theme.global.current.value.dark ? "#ffffff" : "#000000")
const earthyGradientId = `strength-earthy-${useId()}`
const familyFill = family => scentFamilyFill(family, earthyGradientId)
const hidden = ref(new Set())
function toggleFamily(key) {
  const next = new Set(hidden.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  hidden.value = next
}
const hourly = computed(() => buildHourlyScentStacks(timeline.value.series, hidden.value))
watch([timeline, hidden, () => props.active], clearHighlight)
const missingData = computed(() => timeline.value.series.filter(row => row.strength == null || row.missingTenacity))
const viewport = ref(null)
const viewportWidth = ref(360)
let resizeObserver
onMounted(() => {
  resizeObserver = new ResizeObserver(entries => {
    const width = entries[0]?.contentRect.width
    if (width > 0) viewportWidth.value = Math.floor(width)
  })
  resizeObserver.observe(viewport.value)
})
onBeforeUnmount(() => { resizeObserver?.disconnect(); clearHighlight() })
const chartWidth = computed(() => Math.max(360, viewportWidth.value))
const bandWidth = computed(() => (chartWidth.value - 72) / hourly.value.stacks.length)
const barWidth = computed(() => Math.min(34, bandWidth.value * 0.7))
const bars = computed(() => hourly.value.stacks.map((bar, index) => ({ ...bar, x: 56 + (index + 0.5) * bandWidth.value })))
const scale = computed(() => {
  const peak = Math.max(0, ...hourly.value.stacks.map(bar => bar.total)) || 1
  const target = peak / 4
  const power = 10 ** Math.floor(Math.log10(target))
  const step = [1, 2, 5, 10].find(value => value * power >= target) * power
  return { maximum: Math.ceil(peak / step) * step, step }
})
const y = value => 240 - value / scale.value.maximum * 216
const yTicks = computed(() => Array.from({ length: Math.round(scale.value.maximum / scale.value.step) + 1 }, (_, index) => {
  const value = index * scale.value.step
  return { value, y: y(value) }
}))
function formatScore(value) {
  if (!Number.isFinite(value)) return '-'
  return value !== 0 && Math.abs(value) < 0.001 ? value.toExponential(1) : Number(value.toPrecision(3)).toString()
}
function segmentDescription(segment, hour) {
  return `${hour}h - ${segment.family}: ${formatScore(segment.value)} strength. ` + segment.ingredients.map(ingredient =>
    `${ingredient.name}${ingredient.supplier ? ` - ${ingredient.supplier}` : ''}${segment.key === 'other' ? ` (${ingredient.families.join(', ')})` : ''}: ${formatScore(ingredient.value)}`
  ).join('; ')
}
const chartDescription = computed(() => `Scent family strength from 0 to 20 hours in two-hour steps. Top five families by initial weighted strength, with Other at the bottom of each stack. Stronger named families are at the top. ${estimateDecay.value ? 'Linear tenacity estimate.' : 'Constant strength until tenacity.'} Multi-family contributions are shared equally. ${missingData.value.length} ingredient(s) have missing strength or tenacity.`)
</script>

<style scoped>
.strength-timeline { min-width: 0; min-height: 100%; }
.strength-timeline-chart { max-width: 100%; overflow-x: auto; scrollbar-width: thin; }
.strength-timeline-chart svg { display: block; width: 100%; height: auto; color: rgb(var(--v-theme-on-surface)); }
.strength-grid line { stroke: currentColor; stroke-opacity: 0.13; }
.strength-hour-tick { stroke: currentColor; stroke-opacity: 0.4; }
.strength-grid text, .strength-hour-label, .strength-axis-title, .strength-total { fill: currentColor; font-size: 10px; }
.strength-axis-title { font-size: 11px; }
.strength-total { font-size: 9px; }
.strength-segment:hover { opacity: 0.8; }
.strength-segment:focus-visible { outline: 1px solid currentColor; outline-offset: 2px; }
.strength-estimate-toggle :deep(.v-label) { font-size: 0.75rem; }
.strength-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; }
.strength-legend-item { display: flex; gap: 6px; align-items: center; padding: 4px 2px; color: inherit; text-align: left; font: inherit; cursor: pointer; }
.strength-legend-item.is-hidden { opacity: 0.45; text-decoration: line-through; }
.strength-legend-item:disabled { cursor: default; opacity: 0.65; }
.strength-legend-name { min-width: 0; font-size: 0.75rem; overflow-wrap: anywhere; }
.strength-legend-swatch { flex: 0 0 10px; width: 10px; height: 10px; border: 1px solid transparent; border-radius: 1px; }
.strength-legend-value { font-size: 0.7rem; }
.strength-missing summary { cursor: pointer; }
.strength-missing ul { padding-left: 18px; }
.strength-timeline-chart:focus-visible, .strength-legend-item:focus-visible { outline: 2px solid rgb(var(--v-theme-btnActive, 71, 74, 19)); outline-offset: -2px; }
</style>
