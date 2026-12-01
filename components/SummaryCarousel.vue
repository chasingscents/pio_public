<template>
  <div class="summary-carousel">
    <div
      ref="track"
      class="summary-carousel-track"
      :class="{ 'has-previous': hasPrevious, 'has-next': hasNext }"
      tabindex="0"
      role="region"
      aria-label="Recipe summary tables. Use the mouse wheel or scroll horizontally to see more tables."
      @scroll.passive="updateScrollState"
      @wheel="onWheel"
      @pointerdown="onPointerDown"
      @keydown="onKeydown"
      @focusin="onFocusIn"
    >
      <section
        v-for="(panel, index) in panels"
        :key="panel.slot"
        class="summary-carousel-panel"
        :data-summary-index="index"
        role="group"
        :aria-label="panel.label"
      >
        <slot :name="panel.slot" />
      </section>
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue"

const panels = [
  { slot: "recipe", label: "Recipe Summary" },
  { slot: "allergens", label: "Allergen Summary" },
  { slot: "ifra", label: "IFRA Summary" },
  { slot: "ghs", label: "GHS Summary" }
]
const track = ref(null)
const activeIndex = ref(0)
const hasPrevious = ref(false)
const hasNext = ref(false)
let resizeObserver
let resizeFrame
let requestedIndex = null
let pixelGestureDirection = 0
let pixelGestureTimer

function resetPixelGesture() {
  clearTimeout(pixelGestureTimer)
  pixelGestureDirection = 0
}

function onPointerDown() {
  requestedIndex = null
  resetPixelGesture()
}

function continuePixelGesture(direction) {
  pixelGestureDirection = direction
  clearTimeout(pixelGestureTimer)
  pixelGestureTimer = setTimeout(resetPixelGesture, 90)
}

function onWheel(event) {
  // Keep zoom and the wide four-column layout native.
  if (!hasOverflow() || !event.cancelable || event.defaultPrevented ||
      event.ctrlKey || event.metaKey) return

  if (event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
    onPointerDown()
    return
  }

  const direction = Math.sign(event.deltaY)
  // Line/page wheels and large mouse detents move once per event. Group the
  // small pixel events of a trackpad swipe without delaying its first movement.
  const pixelGesture = event.deltaMode === 0 &&
    (Math.abs(event.deltaY) < 40 || pixelGestureDirection !== 0)
  if (pixelGesture && direction === pixelGestureDirection) {
    event.preventDefault()
    continuePixelGesture(direction)
    return
  }

  const nextIndex = (requestedIndex ?? activeIndex.value) + direction
  if (nextIndex < 0 || nextIndex >= panels.length) {
    resetPixelGesture()
    return
  }

  event.preventDefault()
  if (pixelGesture) continuePixelGesture(direction)
  else resetPixelGesture()
  scrollToPanel(nextIndex)
}

function hasOverflow() {
  return track.value && track.value.scrollWidth > track.value.clientWidth + 1
}

function panelScrollLeft(index) {
  const element = track.value
  const panel = element?.children[index]
  if (!panel) return 0
  return Math.max(0, Math.min(element.scrollWidth - element.clientWidth,
    panel.offsetLeft + panel.offsetWidth / 2 - element.clientWidth / 2))
}

function scrollToPanel(index, behavior = "smooth") {
  const element = track.value
  const nextIndex = Math.max(0, Math.min(panels.length - 1, index))
  const panel = element?.children[nextIndex]
  if (!panel || !hasOverflow()) {
    updateScrollState()
    return
  }
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  // Remember the destination before the animation changes the visible index.
  requestedIndex = nextIndex
  element.scrollTo({
    left: panelScrollLeft(nextIndex),
    behavior: reduceMotion ? "instant" : behavior
  })
  updateScrollState()
}

function updateScrollState() {
  const element = track.value
  const maxScroll = element ? Math.max(0, element.scrollWidth - element.clientWidth) : 0
  hasPrevious.value = maxScroll > 1 && element.scrollLeft > 1
  hasNext.value = maxScroll > 1 && element.scrollLeft < maxScroll - 1
  if (!hasOverflow()) {
    requestedIndex = null
    return
  }
  const centre = element.scrollLeft + element.clientWidth / 2
  let nearest = 0
  let distance = Infinity
  Array.from(element.children).forEach((panel, index) => {
    const nextDistance = Math.abs(panel.offsetLeft + panel.offsetWidth / 2 - centre)
    if (nextDistance < distance) {
      nearest = index
      distance = nextDistance
    }
  })
  activeIndex.value = nearest
  if (requestedIndex !== null && Math.abs(element.scrollLeft - panelScrollLeft(requestedIndex)) <= 2) {
    requestedIndex = null
  }
}

function onKeydown(event) {
  // Leave number inputs, selects and the summaries' other controls their own keys.
  if (event.target !== track.value || !hasOverflow()) return
  const currentIndex = requestedIndex ?? activeIndex.value
  const targets = {
    ArrowLeft: currentIndex - 1,
    ArrowRight: currentIndex + 1,
    Home: 0,
    End: panels.length - 1
  }
  if (!(event.key in targets)) return
  event.preventDefault()
  scrollToPanel(targets[event.key])
}

function onFocusIn(event) {
  const panel = event.target.closest?.(".summary-carousel-panel")
  if (panel) scrollToPanel(Number(panel.dataset.summaryIndex))
}

onMounted(() => {
  updateScrollState()
  resizeObserver = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = requestAnimationFrame(() => scrollToPanel(requestedIndex ?? activeIndex.value, "instant"))
  })
  resizeObserver.observe(track.value)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  cancelAnimationFrame(resizeFrame)
  resetPixelGesture()
})
</script>

<style scoped>
.summary-carousel {
  position: relative;
  min-width: 0;
  container-type: inline-size;
  container-name: recipe-summaries;
}

.summary-carousel-track {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: start;
  gap: 12px;
  min-width: 0;
}

.summary-carousel-panel {
  min-width: 0;
}

.summary-carousel-track:focus-visible {
  outline: 2px solid rgb(var(--v-theme-btnActive, 71, 74, 19));
  outline-offset: -2px;
}

@container recipe-summaries (width < 1320px) {
  .summary-carousel-track {
    --summary-peek: 40px;
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    padding-bottom: 8px;
    scrollbar-width: thin;
    overscroll-behavior-x: contain;
  }

  .summary-carousel-track.has-next {
    mask-image: linear-gradient(to right, #000 calc(100% - var(--summary-peek)), transparent);
  }

  .summary-carousel-track.has-previous {
    mask-image: linear-gradient(to right, transparent, #000 var(--summary-peek));
  }

  .summary-carousel-track.has-previous.has-next {
    mask-image: linear-gradient(to right, transparent, #000 var(--summary-peek), #000 calc(100% - var(--summary-peek)), transparent);
  }

  .summary-carousel-panel {
    flex: 0 0 calc(100% - var(--summary-peek) - var(--summary-peek));
    scroll-snap-align: center;
  }

  .summary-carousel-panel:first-child,
  .summary-carousel-panel:last-child {
    flex-basis: calc(100% - var(--summary-peek));
  }
}

@container recipe-summaries (width < 480px) {
  .summary-carousel-track {
    --summary-peek: 32px;
  }
}
</style>
