import { assessGhsMixture } from "@/utils/ghsMixtureRules.js"
import { ghsPictogramDataUri } from "@/utils/ghsPictograms.js"
import { consolidateGhsRows, ghsEntryForCode } from "@/utils/ghsHelpers.js"
import { normaliseSdsSettings } from "@/utils/sdsSettings.js"
import { deriveSdsLabelElements, detectMarinePollutant, selectSdsComposition } from "@/utils/sdsRules.js"
import { deriveSdsPrecautions } from "@/utils/sdsPrecautions.js"

const text = value => String(value ?? "").trim()
const number = value => value == null || text(value) === "" ? null : Number.isFinite(Number(value)) ? Number(value) : null
const missing = "Not available."
const epsilon = 1e-6
const recordFields = ["cas", "sdsLink", "concentration", "ghsClassificationBasis", "ghsBasis", "ghsSpecificLimits", "specificConcentrationLimits", "ghsAdditivity", "ghsAcuteToxicity", "ghsMFactors", "ghsMFactor", "ghsClassificationStatus", "ghsDataIssues", "sdsMustDisclose", "sdsDisclosureLimit", "hasExposureStandard", "workplaceExposureStandard", "occupationalExposureLimit", "exposureLimit"]

export const SDS_PICTOGRAMS = [
  "GHS01 - Exploding bomb", "GHS02 - Flame", "GHS03 - Flame over circle", "GHS04 - Gas cylinder",
  "GHS05 - Corrosion", "GHS06 - Skull and crossbones", "GHS07 - Exclamation mark", "GHS08 - Health hazard", "GHS09 - Environment"
]

export function localIsoDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-")
}

export function captureSdsSnapshot(summary) {
  // Retain the classification model, not the complete ingredient catalogue.
  return JSON.parse(JSON.stringify({
    totalGrams: summary.totalGrams,
    rows: summary.rows || [], section3: summary.section3 || [],
    assumptions: summary.assumptions || [], missing: summary.missing || [], dataIssues: summary.dataIssues || [],
    materials: (summary.materials || []).map(material => ({
      key: material.key, name: material.name, cas: material.cas,
      minPercent: material.minPercent, maxPercent: material.maxPercent, hazards: material.hazards,
      basisNote: text(material.basisNote),
      record: Object.fromEntries(recordFields.filter(key => material.record?.[key] !== undefined).map(key => [key, material.record[key]]))
    }))
  }))
}

export function makeSdsRanges(snapshot) {
  return snapshot.section3.map(row => ({ key: row.key, name: row.name, cas: row.cas, actual: row.percent, lower: row.percent, upper: row.percent, sourceNotes: text(row.notes) }))
}

export function sdsRangeValidation(rows, omittedKeys = []) {
  const omitted = new Set(omittedKeys)
  const errors = [], rowErrors = new Map(), globalErrors = []
  const addRowError = (row, message) => {
    if (!rowErrors.has(row.key)) rowErrors.set(row.key, [])
    rowErrors.get(row.key).push(message)
    errors.push(`${row.name}: ${message}`)
  }
  if (!rows.length) {
    const message = "The formula has no ingredient composition to disclose."
    return { errors: [message], rowErrors, globalErrors: [message] }
  }
  let lowerTotal = 0, upperTotal = 0
  for (const row of rows) {
    // Omitted disclosure ranges do not describe the SDS. Keep their actual
    // percentages in the complete-formula total without changing the edits.
    const { lower, upper } = omitted.has(row.key)
      ? { lower: number(row.actual), upper: number(row.actual) } : sdsRangeBounds(row)
    if (lower == null || upper == null || lower < 0 || upper > 100 || lower > upper) {
      addRowError(row, "Enter 0 ≤ lower concentration ≤ upper concentration ≤ 100.")
    } else {
      lowerTotal += lower; upperTotal += upper
      if (number(row.actual) != null && (row.actual < lower - epsilon || row.actual > upper + epsilon)) addRowError(row, `The range must contain the actual formula concentration (${formatSdsPercent(row.actual)}%).`)
    }
  }
  if (!errors.length && (lowerTotal > 100 + epsilon || upperTotal < 100 - epsilon)) {
    const message = `The ranges cannot describe a 100% mixture (lower total ${formatSdsPercent(lowerTotal)}%; upper total ${formatSdsPercent(upperTotal)}%).`
    errors.push(message); globalErrors.push(message)
  }
  return { errors, rowErrors, globalErrors }
}

export function validateSdsRanges(rows, omittedKeys = []) {
  return sdsRangeValidation(rows, omittedKeys).errors
}

export function formatSdsPercent(value) {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 12 }).format(Number(value) || 0)
}

export function sdsRangeBounds(row) {
  const lowerMissing = row.lower == null || text(row.lower) === ""
  const upperMissing = row.upper == null || text(row.upper) === ""
  return { lower: number(lowerMissing ? row.upper : row.lower), upper: number(upperMissing ? row.lower : row.upper) }
}

export function formatSdsConcentration(row) {
  const { lower, upper } = sdsRangeBounds(row)
  if (lower == null || upper == null) return missing
  const start = formatSdsPercent(lower), end = formatSdsPercent(upper)
  return start === end ? start : `${start}-${end}`
}

export function disclosedSdsSources(snapshot, rows) {
  const materialKeys = new Set(rows.flatMap(row => row.materialKeys || []))
  const byUrl = new Map()
  for (const material of snapshot.materials || []) {
    if (!materialKeys.has(material.key)) continue
    // Only the ingredient's explicit SDS reference is a document source.
    // Legacy GHS-source metadata can contain unrelated or personal references.
    const supplied = material.record?.sdsLink
    for (const value of Array.isArray(supplied) ? supplied : [supplied]) {
      for (const candidate of text(value).match(/https?:\/\/[^\s<>"']+/gi) || []) {
        try {
          const url = new URL(candidate)
          if (!["http:", "https:"].includes(url.protocol)) continue
          if (!byUrl.has(url.href)) byUrl.set(url.href, new Set())
          byUrl.get(url.href).add(text(material.name) || "Ingredient")
        } catch { /* Invalid references are not listed as sources. */ }
      }
    }
  }
  return [...byUrl].map(([url, names]) => `${[...names].join("; ")} SDS - ${url}`)
}

export function sdsRangeNotes(snapshot, ranges, omittedKeys = []) {
  const result = []
  const omitted = new Set(omittedKeys)
  const baseline = new Set(snapshot.rows.filter(row => row.status === "include").map(row => row.code))
  for (const row of ranges) {
    if (omitted.has(row.key)) continue
    const { lower, upper } = sdsRangeBounds(row), actual = number(row.actual)
    if (lower == null || upper == null || actual == null || lower < 0 || upper > 100 || lower > upper) continue
    if (Math.abs(lower - actual) < epsilon && Math.abs(upper - actual) < epsilon) continue
    const notes = []
    if (actual < lower - epsilon || actual > upper + epsilon) notes.push(`The actual formula contains ${formatSdsPercent(actual)}%; the entered range excludes it. Check the range or update the recipe.`)
    const matching = snapshot.materials.filter(material =>
      row.cas !== "unknown" && text(material.cas) === text(row.cas) || row.cas === "unknown" && text(material.name) === text(row.name))
    const sum = bound => matching.reduce((total, material) => total + material[bound], 0)
    const supported = matching.length && actual > 0 && actual < 100 &&
      Math.abs(sum("minPercent") - actual) < epsilon && Math.abs(sum("maxPercent") - actual) < epsilon
    if (!supported) {
      notes.push("A reliable neat-ingredient sensitivity calculation is unavailable for this row (for example, a stock SDS, missing hazard data or uncertain basis). Assess range changes against the supplier SDS.")
    } else {
      const keys = new Set(matching.map(material => material.key))
      for (const endpoint of [...new Set([lower, upper])].filter(value => Math.abs(value - actual) > epsilon)) {
        const scenario = snapshot.materials.map(material => {
          const factor = keys.has(material.key) ? endpoint / actual : (100 - endpoint) / (100 - actual)
          const provisional = material.record.ghsClassificationStatus === "review" || material.record.ghsDataIssues?.length
          return { ...material, minPercent: provisional ? 0 : material.minPercent * factor, maxPercent: material.maxPercent * factor }
        })
        const assessed = consolidateGhsRows(assessGhsMixture(scenario, { incomplete: snapshot.missing.length > 0 }))
        const selected = new Set(assessed.filter(item => item.status === "include").map(item => item.code))
        const added = [...selected].filter(code => !baseline.has(code))
        const removed = [...baseline].filter(code => !selected.has(code))
        const describe = codes => codes.map(code => `${code} (${ghsEntryForCode(code)?.statement || "classification"})`).join("; ")
        if (added.length || removed.length) notes.push(`At ${formatSdsPercent(endpoint)}%, the one-ingredient what-if screen could ${[
          added.length ? "add " + describe(added) : "", removed.length ? "remove or make uncertain " + describe(removed) : ""
        ].filter(Boolean).join(" and ")}. Other ingredients are scaled proportionally to keep the hypothetical formula at 100%.`)
        else if (assessed.some(item => item.status === "review")) notes.push(`At ${formatSdsPercent(endpoint)}%, unresolved classifications remain. This screen cannot confirm that the classification would stay the same.`)
      }
    }
    if (!notes.length) notes.push("No change was detected in the evaluated generic criteria for this one-ingredient what-if. Specific limits, mixture tests and unevaluated hazards still need review.")
    result.push({ key: row.key, name: row.name, notes })
  }
  return result
}

export function buildSdsDraft({ product, settings: input, snapshot, selectedCodes, ranges, omittedKeys = [], signalWord = null, pictograms = null, precautions = "", otherHazards = "" }) {
  const errors = validateSdsRanges(ranges, omittedKeys)
  if (errors.length) throw new Error(errors.join("\n"))
  if (!text(product.name)) throw new Error("Enter a product name.")
  const settings = normaliseSdsSettings(input)
  const chosen = new Set(selectedCodes)
  const hazards = snapshot.rows.filter(row => chosen.has(row.code))
  const automaticPrecautions = deriveSdsPrecautions(hazards, { form: product.form })
  const precautionText = text(precautions) || automaticPrecautions.text ||
    (hazards.length ? missing : "No precautionary statements required for the selected classifications.")
  const labels = deriveSdsLabelElements(hazards, { incomplete: !!snapshot.missing.length })
  if (signalWord == null) signalWord = labels.signalWord
  if (pictograms == null) pictograms = SDS_PICTOGRAMS.filter(value => labels.pictogramIds.includes(value.slice(0, 5)))
  const marine = detectMarinePollutant(snapshot)
  const disclosure = selectSdsComposition(snapshot, ranges)
  const omitted = new Set(omittedKeys)
  const disclosedRows = disclosure.included.filter(row => !omitted.has(row.key))
  const manuallyOmittedRows = disclosure.included.filter(row => omitted.has(row.key))
  const marineValue = !text(settings.marinePollutant) || settings.marinePollutant === "Automatic" ? marine.value : settings.marinePollutant
  const codes = hazards.flatMap(row => row.code.split("+").map(text))
  const has = expression => codes.some(code => expression.test(code))
  const flammable = has(/^H22[0-8]$/)
  const specialist = has(/^H(20\d|21\d|23\d|24\d|25\d|26\d|27\d|28\d)$/)
  const urgentFirstAid = has(/^H(300|301|310|311|330|331)$/)
    ? "Obtain immediate emergency medical assistance after suspected significant exposure.\n" : ""
  const hazardText = expression => hazards.filter(row => row.code.split("+").some(code => expression.test(code))).map(row => `${row.code}: ${row.statement}`).join("\n") || "Data not available."
  // These items belong in the application's review panel, never in the SDS.
  const reviewItems = [...labels.reviewNotes, ...automaticPrecautions.reviewNotes, ...disclosure.reviewNotes,
    ...manuallyOmittedRows.map(row => `${row.name}: manually marked below disclosure requirement and omitted from Section 3.`)]
  for (const key of ["supplierName", "supplierAddress", "supplierTelephone", "emergencyNumbers"]) if (!text(settings[key])) reviewItems.push("Missing " + key + ".")
  if (!signalWord || signalWord === "To be confirmed") reviewItems.push("Confirm the signal word.")
  else if (labels.signalWord !== "To be confirmed" && signalWord !== labels.signalWord) reviewItems.push("The signal word differs from the automatic result.")
  if (JSON.stringify(pictograms.map(value => value.slice(0, 5)).sort()) !== JSON.stringify(labels.pictogramIds)) reviewItems.push("The pictograms differ from the automatic result.")
  for (const row of hazards.filter(row => row.status !== "include")) reviewItems.push(`${row.code} is selected although its formula screening status is ${row.status === "below" ? "below evaluated criteria" : "review required"}.`)
  for (const row of snapshot.rows.filter(row => row.status === "include" && !chosen.has(row.code))) reviewItems.push(`${row.code} meets an evaluated criterion but was deselected.`)
  if (snapshot.missing.length) reviewItems.push("Some formula sources lack hazard information.")
  if (marine.value === "Not determined") reviewItems.push(marine.reason)
  if (marineValue !== marine.value) reviewItems.push("The marine pollutant setting overrides the formula calculation.")
  if (marine.usesFallbackMFactor) reviewItems.push("Aquatic screening uses fallback M=1 where factors are missing.")
  if (!settings.flashPoint) reviewItems.push("Confirm the transport packing group against mixture flash point and other transport criteria; PG III is a default.")
  if (text(product.form).toLowerCase() !== "liquid") reviewItems.push("The classification model covers liquid mixtures; assess this product form independently.")
  for (const row of sdsRangeNotes(snapshot, ranges, omittedKeys)) for (const note of row.notes) reviewItems.push(row.name + ": " + note)
  const section = (number, title, rows, extra = {}) => ({ number, title, rows, ...extra })
  const narrative = (number, value) => [["Information", settings["section" + number] || value]]
  const transport = [["road", "Road / rail (" + (settings.roadRegime || "ADR/RID") + ")"], ["sea", "Sea (IMDG)"], ["air", "Air (ICAO/IATA)"]].map(([key, title]) => [
    title, settings[key + "UnNumber"] || settings.unNumber || missing,
    settings[key + "ProperShippingName"] || settings.properShippingName || missing,
    settings[key + "Class"] || settings.transportClass || missing,
    settings[key + "PackingGroup"] || settings.packingGroup || missing
  ])
  const references = disclosedSdsSources(snapshot, disclosedRows)
  const sections = [
    section(1, "Identification", [
      ["Product identifier", product.name], ...(product.code ? [["Other identifiers / product code", product.code]] : []),
      ["Product form", product.form], ["Identified uses", product.identifiedUses || missing], ["Uses advised against", product.usesAdvisedAgainst || missing],
      ["Supplier", settings.supplierName || missing], ["Street address", settings.supplierAddress || missing],
      ...(settings.supplierCountry ? [["Country", settings.supplierCountry]] : []),
      ...(settings.supplierContact ? [["Contact / department", settings.supplierContact]] : []),
      ["Telephone", settings.supplierTelephone || missing],
      ...(settings.supplierEmail ? [["Email", settings.supplierEmail]] : []), ...(settings.supplierWebsite ? [["Website", settings.supplierWebsite]] : []),
      ["Emergency telephone(s)", settings.emergencyNumbers || missing], ["Emergency availability", settings.emergencyHours || missing]
    ]),
    section(2, "Hazard(s) identification", [
      ["Signal word", ["None", "None (confirmed)"].includes(signalWord) ? "None." : signalWord && signalWord !== "To be confirmed" ? signalWord : "Not determined."],
      ["Hazard pictograms", pictograms.join("; ") || (labels.reviewNotes.length ? "Not determined." : "None.")],
      ["Precautionary statements", precautionText], ["Other hazards", otherHazards || "No further information available."]
    ], { columns: ["Code", "Category", "Hazard statement"], table: hazards.map(row => [row.code, row.categories?.map(value => "Category " + value).join("; ") || "Not determined.", row.statement]) }),
    section(3, "Composition / information on ingredients", [["Chemical nature", "Mixture"], ["Concentrations", "% w/w"]],
      { columns: ["Ingredient", "CAS", "Concentration (%)"], table: disclosedRows.map(row => [row.name, row.cas || "Not available", formatSdsConcentration(row)]),
        note: disclosedRows.length ? "" : manuallyOmittedRows.length ? "No ingredients disclosed." : "No ingredients requiring disclosure." }),
    section(4, "First aid measures", narrative(4, specialist
      ? "Obtain immediate medical assistance following exposure. Avoid further exposure and do not put rescuers at risk. Specific decontamination methods and treatment information are not available."
      : urgentFirstAid + "General: avoid further exposure and obtain medical advice for symptoms or significant exposure. Provide this safety data sheet to the treating clinician.\nInhalation: move to fresh air if safe; obtain urgent assistance for breathing difficulty.\nSkin: remove contaminated clothing and wash affected skin with water. Obtain urgent medical attention for burns, or medical advice for irritation or an allergic reaction.\nEyes: rinse immediately and cautiously with water. Remove contact lenses if easy and continue rinsing. Seek urgent medical attention for eye injury or persistent symptoms.\nIngestion: rinse the mouth; do not induce vomiting. Obtain prompt medical advice. Never give anything by mouth to an unconscious person.\nSymptoms and effects: see Section 11.\nSpecific treatment: no further information available.")),
    section(5, "Firefighting measures", narrative(5, specialist
      ? "Information on compatible extinguishing media, specific combustion products and special firefighting methods is not available. Isolate the area and use suitable protective equipment."
      : `${flammable ? "Flammable liquid and vapour. Suitable media include alcohol-resistant foam, dry chemical, carbon dioxide or water spray. Avoid a direct water jet that could spread a liquid fire." : "Use extinguishing media suitable for the surrounding fire. Mixture flammability data are not available."}\nFirefighters should use suitable protective equipment and self-contained breathing apparatus where smoke or vapours present a risk. Prevent contaminated firewater entering drains. Specific combustion-product information is not available.`)),
    section(6, "Accidental release measures", narrative(6, specialist
      ? "Isolate the area, avoid exposure and prevent entry to drains where safe. Product-specific containment and cleanup information is not available."
      : `${flammable ? "Remove ignition sources if safe. " : ""}Ventilate and restrict access. Avoid contact and inhalation. Use appropriate protective equipment. Prevent entry to drains and waterways. Contain and collect with a compatible inert absorbent for authorised disposal.`)),
    section(7, "Handling and storage", narrative(7, `${flammable ? "Keep away from heat, sparks and flames. Control static discharge during transfer. " : ""}Avoid ingestion, skin and eye contact, and inhalation of vapours or mist. Use ventilation and good workplace hygiene. Keep containers labelled and closed. Specific storage-temperature and segregation data are not available.`)),
    section(8, "Exposure controls / personal protection", narrative(8, "Exposure limits / biological limits: data not available for the mixture.\nEngineering controls: provide adequate ventilation; use local exhaust where necessary to control exposure.\nEye and skin protection: use appropriate eye protection, protective clothing and chemically compatible gloves.\nRespiratory protection: use suitable respiratory protection where engineering controls do not adequately control exposure.\nHygiene measures: wash hands after handling and before eating or drinking.")),
    section(9, "Physical and chemical properties", narrative(9, "No further information available."), { columns: ["Property", "Value"], table: [["Physical state / form", product.form], ...[
      ["Appearance / colour", "appearance"], ["Odour", "odour"], ["Odour threshold", "odourThreshold"], ["Melting / freezing point", "meltingPoint"], ["Boiling point / range", "boilingPoint"],
      ["Flash point / method", "flashPoint"], ["Flammability", "flammability"], ["Explosion limits", "explosiveLimits"], ["Auto-ignition temperature", "autoIgnition"],
      ["Decomposition temperature", "decompositionTemperature"], ["pH", "ph"], ["Kinematic viscosity", "viscosity"], ["Solubility", "solubility"], ["Partition coefficient", "partitionCoefficient"],
      ["Vapour pressure", "vapourPressure"], ["Density / relative density", "density"], ["Relative vapour density", "vapourDensity"], ["Particle characteristics", "particleCharacteristics"]
    ].map(([label, key]) => [label, settings[key] || missing]) ] }),
    section(10, "Stability and reactivity", narrative(10, `${flammable ? "Conditions to avoid: heat and ignition sources.\n" : ""}Reactivity: data not available.\nChemical stability: data not available.\nHazardous reactions: data not available.\nIncompatible materials: data not available.\nHazardous decomposition products: data not available.`)),
    section(11, "Toxicological information", narrative(11, [
      "Acute toxicity:\n" + hazardText(/^H(30[012]|31[012]|33[012])$/),
      "Skin corrosion / irritation:\n" + hazardText(/^H31[456]$/), "Serious eye damage / irritation:\n" + hazardText(/^H3(1[89]|20)$/),
      "Respiratory / skin sensitisation:\n" + hazardText(/^H(317|334)$/), "Germ cell mutagenicity:\n" + hazardText(/^H34/),
      "Carcinogenicity:\n" + hazardText(/^H35/), "Reproductive toxicity:\n" + hazardText(/^H36/),
      "Specific target organ toxicity - single exposure:\n" + hazardText(/^H(37[01]|33[56])$/),
      "Specific target organ toxicity - repeated exposure:\n" + hazardText(/^H37[23]$/), "Aspiration hazard:\n" + hazardText(/^H30[45]$/),
      "Numerical toxicity measures and delayed-effect data for the mixture: not available."
    ].join("\n\n"))),
    section(12, "Ecological information", narrative(12, "Ecotoxicity:\n" + hazardText(/^H4/) + "\n\nPersistence and degradability: data not available.\nBioaccumulative potential: data not available.\nMobility in soil: data not available.\nOther adverse effects: no further information available.")),
    section(13, "Disposal considerations", narrative(13, "Dispose of contents, absorbents and contaminated packaging through an authorised waste contractor according to applicable requirements. Do not discharge to drains or waterways. Residues in empty containers may present hazards; do not reuse without appropriate treatment.")),
    section(14, "Transport information", [
      ["Road / rail classification code", settings.roadClassificationCode || missing], ["Tunnel restriction code", settings.roadTunnelRestriction || missing],
      ["Limited quantity (LQ)", settings.roadLimitedQuantity || missing], ["Excepted quantity (EQ)", settings.roadExceptedQuantity || missing],
      ["Marine pollutant (IMDG)", marineValue],
      ...(settings.subsidiaryRisk ? [["Subsidiary risk", settings.subsidiaryRisk]] : []), ...(settings.environmentalHazards ? [["Environmental hazards", settings.environmentalHazards]] : []),
      ...(settings.emsSchedule ? [["EmS", settings.emsSchedule]] : []), ...(settings.bulkTransport ? [["Bulk transport", settings.bulkTransport]] : []),
      ...(settings.airPassengerInstructions ? [["Passenger aircraft packing instruction / limit", settings.airPassengerInstructions]] : []),
      ...(settings.airCargoInstructions ? [["Cargo aircraft packing instruction / limit", settings.airCargoInstructions]] : []),
      ...(settings.transportPrecautions ? [["Special transport precautions", settings.transportPrecautions]] : []),
      ...[ ["road", "Road / rail"], ["sea", "Sea"], ["air", "Air"] ].filter(([key]) => settings[key + "Notes"]).map(([key, label]) => [label, settings[key + "Notes"]]),
      ...(settings.section14 ? [["Additional transport information", settings.section14]] : [])
    ], { columns: ["Mode", "UN number", "Proper shipping name", "Class", "Packing group"], table: transport }),
    section(15, "Regulatory information", narrative(15, "Classification framework: GHS 7.\nChemical inventory, introduction and poisons-scheduling information: not available.")),
    section(16, "Other information", [
      ["Preparation / revision date", product.date || localIsoDate()], ["Version", settings.sdsVersion || "1.0"],
      ...(settings.preparedBy ? [["Prepared / reviewed by", settings.preparedBy]] : []),
      ["Classification method", "GHS mixture methods using ingredient hazard information." + (snapshot.assumptions.length ? " Aquatic calculations use M=1 where an M-factor is unavailable." : "")],
      ["Sources", references.join("\n") || missing],
      ["Abbreviations", "GHS: Globally Harmonized System of Classification and Labelling of Chemicals. CAS: Chemical Abstracts Service. ADR/RID: road/rail dangerous goods agreements. IMDG: International Maritime Dangerous Goods Code. ICAO/IATA: air transport organisations. LQ: limited quantity. EQ: excepted quantity."],
      ...(settings.section16 ? [["Additional information", settings.section16]] : [])
    ])
  ]
  return { name: text(product.name), date: product.date || localIsoDate(), version: settings.sdsVersion || "1.0", sections, reviewItems }
}


export function escapeSdsHtml(value) {
  return String(value ?? "").replace(/[\u2013\u2014\u2212]/g, "-").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character])
}

function pictogramMarkup(value) {
  const labels = text(value).split(";").map(text).filter(Boolean)
  const pictures = labels.map(label => ({ label, src: ghsPictogramDataUri(label) }))
  if (!pictures.some(picture => picture.src)) return escapeSdsHtml(value)
  return '<div class="sds-pictograms">' + pictures.map(({ label, src }) => src
    ? `<figure class="sds-pictogram"><img src="${escapeSdsHtml(src)}" alt="${escapeSdsHtml(label)}" width="72" height="72"><figcaption>${escapeSdsHtml(label)}</figcaption></figure>`
    : `<span>${escapeSdsHtml(label)}</span>`).join("") + "</div>"
}

export function sdsDraftHtml(draft) {
  const escape = escapeSdsHtml
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(draft.name)} - SDS DRAFT</title><style>
    *{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#202020;max-width:1000px;margin:28px auto;padding:0 24px;font-size:12px;line-height:1.5}header{border-bottom:3px solid #333;padding-bottom:14px}h1{font-size:25px;margin:0}h2{font-size:15px;background:#eee;padding:8px;margin:24px 0 10px;break-after:avoid}h3{font-size:18px;margin:8px 0}.draft{color:#a42323;font-weight:bold}table{border-collapse:collapse;width:100%;margin:12px 0;table-layout:fixed}th,td{border:1px solid #ccc;padding:7px;vertical-align:top;overflow-wrap:anywhere;white-space:pre-line}th{background:#f2f2f2;text-align:left}.details td:first-child{width:25%;font-weight:bold}.note{color:#555;white-space:pre-line}footer{margin-top:24px;border-top:1px solid #aaa;padding-top:10px}.sds-pictograms{display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px;white-space:normal}.sds-pictogram{margin:0;max-width:110px;text-align:center;break-inside:avoid}.sds-pictogram img{display:block;width:72px;height:72px;object-fit:contain;margin:0 auto}.sds-pictogram figcaption{font-size:10px;line-height:1.3;margin-top:4px}@page{size:A4;margin:15mm}@media print{body{max-width:none;margin:0;padding:0;font-size:10px}thead{display:table-header-group}tr{break-inside:avoid}header{break-after:avoid}.print-button{display:none}h2{background:#eee!important;print-color-adjust:exact}}
    </style></head><body><header><div class="draft">DRAFT</div><h1>SAFETY DATA SHEET</h1><h3>${escape(draft.name)}</h3><div>Date: ${escape(draft.date)} · Version: ${escape(draft.version)}</div><button class="print-button" onclick="window.print()">Print / Save as PDF</button></header>${draft.sections.map(section => `<section><h2>${section.number}. ${escape(section.title)}</h2><table class="details"><tbody>${section.rows.map(([key, value]) => `<tr><td>${escape(key)}</td><td>${section.number === 2 && key === "Hazard pictograms" ? pictogramMarkup(value) : escape(value)}</td></tr>`).join("")}</tbody></table>${section.columns ? `<table><thead><tr>${section.columns.map(column => `<th>${escape(column)}</th>`).join("")}</tr></thead><tbody>${section.table.map(row => `<tr>${row.map(value => `<td>${escape(value)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : ""}${section.note ? `<p class="note">${escape(section.note)}</p>` : ""}</section>`).join("")}<footer class="draft">End of Safety Data Sheet - ${escape(draft.name)}</footer></body></html>`
}
