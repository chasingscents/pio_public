import { readBatchContext } from '~~/server/utils/batchesStore.js'

export default defineEventHandler(() => readBatchContext())
