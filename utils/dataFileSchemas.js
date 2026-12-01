import { SDS_FIELD_GROUPS } from './sdsSettings.js'

const field = (key, type = 'text', aliases = []) => ({ key, type, aliases })
const categoryNames = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'FiveA', 'FiveB', 'FiveC', 'FiveD', 'SevenA', 'SevenB', 'TenA', 'TenB', 'ElevenA', 'ElevenB']
const categoryLabels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '5A', '5B', '5C', '5D', '7A', '7B', '10A', '10B', '11A', '11B']
const identity = [field('id', 'any'), field('key'), field('name', 'text', ['Ingredient', 'Ingredient name']), field('names', 'list')]
const ingredientFields = [
  ...identity, field('cas', 'any', ['CAS number', 'CAS Registry Number']), field('concentration', 'number', ['Concentration (%)', 'Conc (%)']),
  field('solvent'), field('inci', 'text', ['INCI name']), field('supplier'), field('manufacturer'),
  field('quantity', 'number', ['Quantity (g)', 'Amount (g)']), field('price', 'number', ['Price (AUD)', 'Cost (AUD)']),
  field('purchased', 'boolean'), field('description'), field('synonyms', 'list'), field('tags', 'list'),
  field('tenacity', 'number', ['Tenacity (hours)']), field('strength', 'number'), field('scentFamily', 'list'), field('chemicalFamily', 'list'),
  field('type', 'list'), field('isAllergen', 'boolean'), field('ifraMaxLimit', 'number'), field('aicisCategory', 'text', ['AICIS']),
  field('ec', 'text', ['EC number']), field('euReach'), field('sdsLink'), field('ghsClassification', 'list', ['GHS codes']),
  field('ghsCategory', 'json'), field('allergenList', 'json'), field('ifraList', 'json')
]

export const DATA_FILE_SCHEMAS = {
  ingredients: {
    title: 'Ingredients', required: [['name', 'names']], requiredText: 'name (or names)', fields: ingredientFields,
    notes: 'One ingredient per row. Lists such as tags and scentFamily accept semicolon-separated values or a JSON array. allergenList, ifraList and ghsCategory use JSON arrays in their cells.'
  },
  accords: {
    title: 'Accords', required: [['name'], ['items']], requiredText: 'name and items',
    fields: [...identity, field('cas'), field('type'), field('kind'), field('items', 'json'), field('concentration', 'number'), field('solvent'), field('description'), field('tags', 'list'), field('allergenList', 'json'), field('ifraList', 'json')],
    defaults: { type: 'ACCORD', cas: 'ACCORD' },
    notes: 'One accord per row. items contains a JSON array of its ingredient rows, including their IDs, suppliers and gramsAdded. For example: [{"name":"Vanillin","cas":"121-33-5","gramsAdded":1}]. Download an existing accord as a starting template.'
  },
  allergens: {
    title: 'Allergens', required: [['name', 'names', 'inci', 'cas']], requiredText: 'at least one of name, names, inci or cas',
    fields: [...identity, field('inci', 'text', ['INCI name']), field('cas', 'list', ['CAS number'])],
    notes: 'One allergen per row. Multiple CAS numbers can be separated with semicolons or written as a JSON array.'
  },
  ifra: {
    title: 'IFRA', required: [['name', 'names', 'inci', 'cas']], requiredText: 'at least one of name, names, inci or cas',
    fields: [...identity, field('inci'), field('cas', 'list', ['CAS number']), field('synonyms', 'list'), field('recommendation', 'list'),
      field('flavorRequirements'), field('restrictionNotes'), field('prohibitionNotes'), field('specificationNotes'),
      ...categoryNames.map((name, index) => field('category' + name, 'number', ['Category ' + categoryLabels[index], 'Cat. ' + categoryLabels[index]]))],
    notes: 'One IFRA entry per row. Category limits are numbers. recommendation accepts restriction, specification or prohibition (or R, S, P); separate multiple values with semicolons.'
  },
  sds: {
    title: 'SDS defaults', single: true, required: [], requiredText: 'at least one recognised header; exactly one data row',
    fields: SDS_FIELD_GROUPS.flatMap(group => group.fields).map(({ key, label }) => field(key, 'text', [label])),
    notes: 'Use one data row for the complete defaults profile. Omitted fields use the usual SDS defaults. Uploading changes the editable fields; click Save in Settings to apply them.'
  }
}

export const normaliseDataHeader = value => String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
export function dataFileSchema(key) { return DATA_FILE_SCHEMAS[key] || null }
