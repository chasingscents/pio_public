import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"

// Native table rows keep the existing column layout, actions and mobile view.
// Heights are measured because names, badges and mobile details can wrap.
export function useVirtualIngredientRows(items) {
  const scrollContainer = ref(null)
  const tableHeader = ref(null)
  const scrollTop = ref(0)
  const viewportHeight = ref(480)
  const headerHeight = ref(36)
  const estimatedHeight = ref(48)
  const offsets = shallowRef([0])
  let measuredHeights = new WeakMap()
  const rows = new Map()
  let observer = null
  let frame = null
  let resizeTimer = null
  let viewportWidth = 0
  let mounted = false
  let disposed = false

  function rebuildOffsets(preserveScroll = false) {
    const container = scrollContainer.value
    const anchor = preserveScroll && container?.scrollTop > 0
      ? indexAt(Math.max(0, container.scrollTop - headerHeight.value)) : null
    const previousOffset = anchor === null ? 0 : offsets.value[anchor] || 0
    const list = items.value
    const next = new Array(list.length + 1)
    next[0] = 0
    for (let index = 0; index < list.length; index++) {
      next[index + 1] = next[index] + (measuredHeights.get(list[index]) || estimatedHeight.value)
    }
    offsets.value = next
    if (anchor !== null) {
      container.scrollTop += (next[anchor] || 0) - previousOffset
      scrollTop.value = container.scrollTop
    }
  }

  function readViewport() {
    const container = scrollContainer.value
    if (!container) return
    if (viewportWidth && viewportWidth !== container.clientWidth) {
      if (resizeTimer !== null) clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        resizeTimer = null
        measuredHeights = new WeakMap()
        rebuildOffsets(true)
        scheduleMeasurements()
      }, 120)
    }
    viewportWidth = container.clientWidth
    scrollTop.value = container.scrollTop
    viewportHeight.value = container.clientHeight
    headerHeight.value = tableHeader.value?.getBoundingClientRect().height || 0
  }

  function scheduleMeasurements() {
    if (disposed || frame !== null) return
    frame = requestAnimationFrame(() => {
      frame = null
      if (disposed) return
      let changed = false
      for (const [element, item] of rows) {
        const height = element.getBoundingClientRect().height
        if (height > 0 && Math.abs((measuredHeights.get(item) || estimatedHeight.value) - height) > 0.5) {
          measuredHeights.set(item, height)
          changed = true
        }
      }
      if (changed) rebuildOffsets(true)
      readViewport()
    })
  }

  function setRowRef(element, item) {
    for (const [current, record] of rows) {
      if (record === item && current !== element) {
        observer?.unobserve(current)
        rows.delete(current)
      }
    }
    if (!element || rows.get(element) === item) return
    rows.set(element, item)
    observer?.observe(element)
    if (mounted) scheduleMeasurements()
  }

  function indexAt(position) {
    const values = offsets.value
    let low = 0
    let high = Math.max(0, values.length - 2)
    while (low < high) {
      const middle = Math.floor((low + high + 1) / 2)
      if (values[middle] <= position) low = middle
      else high = middle - 1
    }
    return low
  }

  const range = computed(() => {
    const length = items.value.length
    if (!length) return { start: 0, end: 0 }
    const overscan = 8
    const start = Math.max(0, indexAt(Math.max(0, scrollTop.value - headerHeight.value)) - overscan)
    const end = Math.min(length, indexAt(scrollTop.value + Math.max(viewportHeight.value, 1)) + overscan + 1)
    return { start, end: Math.max(start + 1, end) }
  })
  const visibleItems = computed(() => items.value.slice(range.value.start, range.value.end))
  const firstIndex = computed(() => range.value.start)
  watch(visibleItems, list => {
    if (typeof document === "undefined") return
    for (const [element, item] of rows) {
      if (!list.includes(item) && element.contains(document.activeElement)) {
        scrollContainer.value?.focus({ preventScroll: true })
        break
      }
    }
  })
  const topPadding = computed(() => offsets.value[range.value.start] || 0)
  const bottomPadding = computed(() => Math.max(0,
    (offsets.value[items.value.length] || 0) - (offsets.value[range.value.end] || 0)))

  function resetScroll() {
    scrollTop.value = 0
    if (scrollContainer.value) scrollContainer.value.scrollTop = 0
  }

  watch(items, () => {
    resetScroll()
    rebuildOffsets()
    if (mounted) nextTick(scheduleMeasurements)
  }, { immediate: true, flush: "sync" })

  function onScroll() {
    if (scrollContainer.value) scrollTop.value = scrollContainer.value.scrollTop
  }

  function onResize() {
    const nextEstimate = typeof window !== "undefined" && window.innerWidth <= 760 ? 100 : 48
    if (estimatedHeight.value !== nextEstimate) {
      estimatedHeight.value = nextEstimate
      rebuildOffsets(true)
    }
    readViewport()
    scheduleMeasurements()
  }

  onMounted(() => {
    mounted = true
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(scheduleMeasurements)
      if (scrollContainer.value) observer.observe(scrollContainer.value)
      if (tableHeader.value) observer.observe(tableHeader.value)
      for (const element of rows.keys()) observer.observe(element)
    }
    window.addEventListener("resize", onResize)
    onResize()
  })

  onBeforeUnmount(() => {
    disposed = true
    observer?.disconnect()
    rows.clear()
    if (frame !== null) cancelAnimationFrame(frame)
    if (resizeTimer !== null) clearTimeout(resizeTimer)
    window.removeEventListener("resize", onResize)
  })

  return { scrollContainer, tableHeader, visibleItems, firstIndex, topPadding, bottomPadding, setRowRef, onScroll, resetScroll }
}
