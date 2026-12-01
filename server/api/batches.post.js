import { logBatch } from '~~/server/utils/batchesStore.js'

export default defineEventHandler(async event => logBatch(await readBody(event)))
