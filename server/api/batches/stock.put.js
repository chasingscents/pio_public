import { saveBatchStock } from '~~/server/utils/batchesStore.js'

export default defineEventHandler(async event => saveBatchStock(await readBody(event)))
