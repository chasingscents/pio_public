import { saveBatchTracking } from '~~/server/utils/batchesStore.js'

export default defineEventHandler(async event => saveBatchTracking(await readBody(event)))
