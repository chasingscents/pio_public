import { reactive, ref } from 'vue'

/** Move existing row objects without copying or changing their values. */
export function reorderTableRows(rows, sourceKey, targetKey, keyFor, after = false) {
  const keys = rows.map(keyFor)
  const from = keys.indexOf(sourceKey), target = keys.indexOf(targetKey)
  if (from < 0 || target < 0 || from === target || keys.lastIndexOf(sourceKey) !== from || keys.lastIndexOf(targetKey) !== target) return rows
  let destination = target + (after ? 1 : 0)
  if (from < destination) destination--
  if (destination === from) return rows
  const next = rows.slice(), [row] = next.splice(from, 1)
  next.splice(destination, 0, row)
  return next
}

/** Native handle dragging, with keyboard movement through the same save path. */
export function useRowReorder({ rows, keyFor, save, labelFor = row => row.name || 'Row', enabled = () => true }) {
  const draggedKey = ref(''), targetKey = ref(''), after = ref(false), message = ref('')
  function end() { draggedKey.value = ''; targetKey.value = ''; after.value = false }
  function start(event, key) {
    const list = rows(), keys = list.map(keyFor)
    if (!enabled() || !key || keys.filter(value => value === key).length !== 1) { event.preventDefault(); end(); return }
    draggedKey.value = key; targetKey.value = ''; message.value = ''
    if (event.dataTransfer) { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('application/x-ingredient-organiser-row', key) }
  }
  function over(event, key) {
    if (!enabled() || !draggedKey.value || key === draggedKey.value || !rows().some((row, index) => keyFor(row, index) === key)) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    const rect = event.currentTarget?.getBoundingClientRect?.()
    targetKey.value = key
    after.value = !!rect && event.clientY > rect.top + rect.height / 2
  }
  function apply(list, next, key) {
    const oldIndex = list.findIndex((row, position) => keyFor(row, position) === key)
    if (next === list || oldIndex < 0) return false
    const moved = list[oldIndex]
    if (save(next) === false) return false
    const destination = next.indexOf(moved)
    message.value = `${labelFor(moved)} moved to row ${destination + 1} of ${next.length}.`
    return true
  }
  function drop(event, key) {
    if (!enabled() || !draggedKey.value) return
    event.preventDefault(); event.stopPropagation?.()
    over(event, key)
    const source = draggedKey.value, list = rows()
    const next = reorderTableRows(list, source, key, keyFor, after.value)
    end()
    return apply(list, next, source)
  }
  function moveBy(key, direction) {
    if (!enabled()) return false
    end()
    const list = rows(), index = list.findIndex((row, position) => keyFor(row, position) === key)
    const target = index + Math.sign(direction)
    if (index < 0 || target < 0 || target >= list.length) return false
    const next = reorderTableRows(list, key, keyFor(list[target], target), keyFor, direction > 0)
    return apply(list, next, key)
  }
  return reactive({ draggedKey, targetKey, after, message, start, over, drop, end, moveBy })
}
