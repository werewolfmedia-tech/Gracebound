import { origins, attrs, attrKeys, affinities, builds } from './builds.mjs'
export let DB
export const sum = (xs) => xs.reduce((a, b) => a + b, 0)
export const cap = (v, a = 0, b = 99) => Math.max(a, Math.min(b, v))
export const origin = (c) =>
  origins[c.origin] || { name: 'Unknown origin', stats: Array(8).fill(1), portrait: 9 }
export const keyFor = (kind, id) => kind + (kind === 'w' ? id - (id % 10000) : id)
export const armorSlots = ['Head', 'Chest', 'Arms', 'Legs']
export const spellTypes = ['Sorcery', 'Incantation']
export const attackTypes = [
  'Physical',
  'Magic',
  'Fire',
  'Lightning',
  'Holy',
  'Poison',
  'Rot',
  'Bleed',
  'Frost',
  'Sleep',
  'Madness',
  'Death',
]
export const weaponStats = attrKeys.slice(3)
export const mismatched = (c) => sum(c.stats) !== c.level + 79
export const normalMax = (stat) => Math.max(0, Math.min(99, stat))
export const fmt = (n) => Math.floor(n || 0).toLocaleString('en-US')
export const fmtTime = (seconds) =>
  Math.floor(seconds / 3600) + 'h ' + String(Math.floor((seconds % 3600) / 60)).padStart(2, '0') + 'm'
export const label = (key) => DB.items[key]?.n || 'Unknown ' + key
export const isCaster = (i) => !!(i?.variant?.incantationTool || i?.variant?.sorceryTool)
export const isShield = (i) => [65, 67, 69].includes(i?.type)
export const ranged = (i) => [50, 51, 53, 55, 56].includes(i?.type)
export const typeNames = { w: 'Armament', g: 'Item', a: 'Armor', x: 'Ash of War', t: 'Talisman', '?': 'Item' }
export function setup(data) {
  DB = data
  DB.saturation = {}
  for (const [id, points] of Object.entries(data.calcCorrectGraphs)) {
    DB.saturation[id] = Array.from({ length: 151 }, (_, stat) => {
      if (stat <= 1) return points[0].maxGrowVal
      const end = points.findIndex((row) => row.maxVal >= stat)
      if (end < 1) return points.at(-1).maxGrowVal
      const a = points[end - 1],
        b = points[end]
      const t = (stat - a.maxVal) / (b.maxVal - a.maxVal)
      const k = a.adjPt >= 0 ? t ** (a.adjPt || 1) : 1 - (1 - t) ** -a.adjPt
      return a.maxGrowVal + k * (b.maxGrowVal - a.maxGrowVal)
    })
  }
}
export function makeItem(key, plus = 0, aff = 0) {
  const kind = key[0],
    base = +key.slice(1)
  const def = DB.items[key] ?? { n: typeNames[kind] + ' #' + base, c: 'Unidentified' }
  const group =
    kind === 'w'
      ? def.type
        ? 'Weapons'
        : 'Ammunition'
      : kind === 'a'
        ? 'Armor'
        : kind === 't'
          ? 'Talismans'
          : kind === 'x'
            ? 'Ashes of War'
            : spellTypes.includes(def.c)
              ? 'Spells'
              : def.c === 'Upgrade material'
                ? 'Upgrades'
                : def.c === 'Crafting material'
                  ? 'Materials'
                  : def.c === 'Spirit ash'
                    ? 'Spirit ashes'
                    : def.c === 'Consumable'
                      ? 'Consumables'
                      : 'Other'
  const variant = kind === 'w' ? DB.variants[base + 100 * aff] : null
  const title = (variant?.name || def.n) + (plus ? ' +' + plus : '')
  return {
    ...def,
    key,
    kind,
    base,
    group,
    title,
    plus,
    aff,
    variant,
    req: variant?.requirements || def.req || {},
    qty: 1,
  }
}
export function hydrate(ch) {
  const items = ch.items.map((row, idx) => {
    const weapon = row.kind === 'w'
    const o = makeItem(
      keyFor(row.kind, row.id),
      weapon ? row.id % 100 : 0,
      weapon ? Math.floor(row.id / 100) % 100 : 0,
    )
    const spell = row.kind === 'g' && ch.spells.includes(row.id)
    const quick = row.kind === 'g' && ch.quick.includes(row.id)
    const pouch = row.kind === 'g' && ch.pouch.includes(row.id)
    const slot = row.slot || (spell ? 'Memory' : quick ? 'Quick item' : pouch ? 'Pouch' : null)
    return { ...o, ...row, idx, slot: row.stored ? null : slot }
  })
  // Socketed Ashes have instance records, but are absent from loose bag lists.
  for (const host of items.filter((i) => i.kind === 'w' && i.ash)) {
    const ash = makeItem('x' + host.ash)
    items.push({
      ...ash,
      id: host.ash,
      idx: items.length,
      attached: host.title,
      stored: host.stored,
      slot: host.slot ? 'On ' + host.slot : null,
      sequence: host.sequence,
    })
  }
  const equipped = items.filter((i) => i.slot && ['Armor', 'Weapons', 'Talismans'].includes(i.group))
  return {
    ...ch,
    items,
    equipped,
    active:
      equipped.find((x) => x.slot === 'R' + (ch.hands[2] + 1)) ||
      equipped.find((x) => x.slot.startsWith('R')),
  }
}
export function requirements(item, stats, two = false) {
  const apply = (two && !item.variant?.paired) || [50, 51, 53, 56].includes(item.type)
  return Object.entries(item.req).map(([name, min]) => {
    const index = attrKeys.indexOf(name),
      need = index === 3 && apply ? Math.ceil(min / 1.5) : min
    return { index, min, need, missing: Math.max(0, need - stats[index]) }
  })
}
export const gaps = (i, s, two = false) => requirements(i, s, two).filter((x) => x.missing)
export const canUse = (i, s, two = false) => !gaps(i, s, two).length

// Regulation data uses five damage channels, then seven status channels.
// Evaluate the individual correction curves before truncating each final channel.
export function attack(item, stats, two = false) {
  const v = item?.variant
  if (!v) return null
  const series = DB.reinforceTypes[v.reinforceTypeId]
  const up = series[item.plus]
  if (!up) return null
  const strBoost = (two && !v.paired) || [50, 51, 53, 56].includes(v.weaponType)
  const actual = Object.fromEntries(weaponStats.map((n, i) => [n, stats[i + 3]]))
  if (strBoost) actual.str = Math.floor(actual.str * 1.5)
  const corrections = DB.attackElementCorrects[v.attackElementCorrectId]
  const base = Object.fromEntries(v.attack)
  v.statusSpEffectParamIds?.forEach((id, k) => {
    if (id) Object.assign(base, DB.statusSpEffectParams[id + (up['statusSpEffectId' + (k + 1)] || 0)])
  })
  const factor = Object.fromEntries(v.attributeScaling)
  const scaling = Object.fromEntries(v.attributeScaling.map(([a, n]) => [a, n * up.attributeScaling[a]]))
  const damage = [],
    status = []
  let cast = 0
  for (let j = 0; j < 12; j++) {
    const raw = (base[j] || 0) * (up.attack[j] ?? 1)
    if (!raw && !(isCaster(item) && j < 5)) continue
    const graph = DB.saturation[v.calcCorrectGraphIds[j] ?? (j < 5 ? 0 : 6)]
    const channel = j < 5 ? corrections[j] : [5, 7, 9, 10].includes(j) ? { arc: true } : {}
    let ratio = 1
    for (const a of weaponStats) {
      const adjust = channel?.[a]
      if (!adjust) continue
      if (actual[a] < (item.req[a] || 0)) {
        ratio = 0.6
        break
      }
      if (!scaling[a]) continue
      const n =
        adjust === true ? scaling[a] : (scaling[a] * adjust) / (factor[a] * series[0].attributeScaling[a])
      ratio += n * graph[actual[a]]
    }
    if (j < 5 && isCaster(item)) cast = Math.max(cast, Math.floor(100 * ratio))
    if (raw > 0) (j < 5 ? damage : status).push([attackTypes[j], Math.floor(raw * ratio)])
  }
  return {
    damage,
    status,
    ar: sum(damage.map((x) => x[1])),
    cast,
    scaling,
    bleed: status.find((x) => x[0] === 'Bleed')?.[1] || 0,
    valid: canUse(item, stats, two),
  }
}
export function bonuses(stats, gear) {
  const a = [...stats]
  let capacity = 1,
    hp = 1,
    fp = 1,
    stamina = 1,
    poise = 1
  for (const item of gear) {
    if (item.kind !== 't') continue
    const id = item.base
    const bonus = {
      1050: [0, 2, 3, 4],
      1051: [0, 2, 3, 4],
      1060: [3],
      1070: [4],
      1080: [5],
      1090: [6],
      1220: [1, 5, 6, 7],
      1221: [1, 5, 6, 7],
      1250: [4],
      8020: [7],
    }[id]
    for (const i of bonus || []) a[i] = normalMax(a[i] + ([1050, 1220].includes(id) ? 3 : 5))
    capacity *= { 1030: 1.15, 1031: 1.17, 1032: 1.19, 1040: 1.05, 1041: 1.065, 1042: 1.08 }[id] || 1
    hp *=
      { 1000: 1.06, 1001: 1.07, 1002: 1.08, 7000: 1.1, 1040: 1.03, 1041: 1.035, 1042: 1.04, 3080: 0.85 }[
        id
      ] || 1
    fp *= { 1010: 1.07, 1011: 1.09, 1012: 1.11, 7010: 1.125 }[id] || 1
    stamina *=
      { 1020: 1.11, 1021: 1.13, 1022: 1.15, 7020: 1.17, 1040: 1.0675, 1041: 1.0825, 1042: 1.1 }[id] || 1
    if (id === 1210) poise = 4 / 3
  }
  const val = (k, i) => DB.curves[k][a[i] - 1] || 0
  return {
    stats: a,
    limit: Math.round(10 * val('equipLoad', 2) * capacity) / 10,
    hp: Math.floor(val('hp', 0) * hp),
    fp: Math.floor(val('fp', 1) * fp),
    stamina: Math.floor(val('stamina', 2) * stamina),
    poise,
  }
}
export function loadout(stats, gear) {
  const bonusesNow = bonuses(stats, gear)
  const weight = Math.round(sum(gear.map((x) => x.w || 0)) * 10) / 10
  const ratio = weight / bonusesNow.limit
  const roll = ratio < 0.3 ? 'Light' : ratio < 0.7 ? 'Medium' : ratio < 1 ? 'Heavy' : 'Overloaded'
  const armor = gear.filter((x) => x.kind === 'a')
  const poise = Math.round(sum(armor.map((x) => x.p || 0)) * bonusesNow.poise)
  const defense = Array.from(
    { length: 8 },
    (_, j) => Math.round((1 - armor.reduce((v, a) => v * (1 - (a.defense?.[j] || 0) / 100), 1)) * 1000) / 10,
  )
  return { ...bonusesNow, weight, ratio, roll, poise, defense, unknown: gear.some((x) => x.w == null) }
}

export function defaultBuild(ch) {
  return builds.find((x) => x.origin === ch.origin) || builds[0]
}
export function levelCost(level) {
  if (level >= 713) return 0
  return Math.floor(((10 + Math.max(0, level - 11) * 2) * (level + 81) ** 2) / 100) + 1
}
export function minimums(ch, build) {
  return build.stats.map((n, i) => Math.max(n, origin(ch).stats[i]))
}
export function gearStatus(ch, goal) {
  const item = makeItem(goal.key, goal.plus, goal.aff ?? 0)
  const candidates = ch.items.filter((a) => a.key === goal.key)
  const matched = (i) => goal.aff == null || goal.aff === i.aff
  const have = candidates.sort(
    (a, b) =>
      Number(matched(b)) - Number(matched(a)) || b.plus - a.plus || Number(a.stored) - Number(b.stored),
  )[0]
  const complete = !!have && have.plus >= goal.plus && matched(have)
  const changeAffinity = !!have && !matched(have)
  return { goal, item, have, complete, changeAffinity, need: gaps(item, ch.stats) }
}
export function progress(ch, build) {
  const target = minimums(ch, build)
  const start = origin(ch).stats
  const want = target.map((n, i) => Math.max(0, n - ch.stats[i]))
  const left = sum(want)
  const total = sum(target.map((v, i) => v - start[i]))
  const statProgress = total ? cap(1 - left / total, 0, 1) : 1
  const gear = build.gear.map((g) => gearStatus(ch, g))
  const owned = gear.filter((g) => g.have).length
  const done = gear.filter((g) => g.complete).length
  const gProgress = gear.length ? done / gear.length : 1
  const value = gear.length ? (total ? 0.65 * statProgress + 0.35 * gProgress : gProgress) : statProgress
  const pct = left === 0 && done === gear.length ? 100 : Math.min(99, Math.round(100 * value))
  const route = levelRoute(ch, build, target, gear)
  return {
    target,
    want,
    left,
    gear,
    owned,
    done,
    pct,
    statProgress,
    route,
    cost: sum(route.map((x) => x.cost)),
    projected: ch.level + left,
    baseLevel: sum(target) - 79,
  }
}
export function levelRoute(ch, build, target, gear) {
  const route = [],
    stats = [...ch.stats]
  const primary = gear.filter(
    (g) => g.item.kind === 'w' || g.item.c === 'Incantation' || g.item.c === 'Sorcery',
  )
  let total = 0
  while (ch.level + route.length < 713) {
    let choice = -1,
      score = -1,
      why = ''
    for (let i = 0; i < 8; i++) {
      const remain = target[i] - stats[i]
      if (remain <= 0) continue
      let weight = remain / Math.max(1, target[i] - origin(ch).stats[i]) + remain / 100
      let note = 'Move toward the ' + attrs[i] + ' target.'
      if (i === 0 && stats[0] < 40) {
        weight += stats[0] < 20 ? 6 : 1.4
        note = 'Increase your HP buffer.'
      }
      if (i === 2 && stats[i] < 18) {
        weight += 1.25
        note = 'Improve stamina and equip capacity.'
      }
      if (i === 1 && stats[i] < 18) {
        weight += 0.8
        note = 'Add FP for spells and weapon skills.'
      }
      const unlock = primary.find(
        (g) => g.item.req[attrKeys[i]] > stats[i] && g.item.req[attrKeys[i]] <= target[i],
      )
      if (unlock) {
        weight += (unlock.have ? 8 : 2.4) + 1 / (unlock.item.req[attrKeys[i]] - stats[i])
        note = 'Meet the requirement for ' + unlock.item.n + '.'
      }
      if (weight > score) {
        choice = i
        score = weight
        why = note
      }
    }
    if (choice < 0) break
    const level = ch.level + route.length + 1
    const cost = levelCost(level - 1)
    total += cost
    route.push({ level, cost, total, attr: choice, to: ++stats[choice], why })
  }
  return route
}
export function stoneFor(max, step) {
  if (max === 25 && step >= 1 && step <= 25)
    return {
      key: 'g' + (step === 25 ? 10140 : 10100 + Math.floor((step - 1) / 3)),
      qty: step === 25 ? 1 : 2 + 2 * ((step - 1) % 3),
    }
  if (max === 10 && step >= 1 && step <= 10)
    return { key: 'g' + (step === 10 ? 10168 : step === 9 ? 10200 : 10159 + step), qty: 1 }
  return null
}
export function stones(ch, gear) {
  const stock = {},
    plan = [],
    all = {}
  for (const x of ch.items) stock[x.key] = (stock[x.key] || 0) + x.qty
  for (const { goal, item, have } of gear) {
    const plus = have?.plus || 0
    if (item.kind !== 'w' || goal.plus <= plus) continue
    const steps = []
    for (let next = plus + 1; next <= goal.plus; next++) {
      const stone = stoneFor(item.m, next)
      if (!stone) continue
      all[stone.key] = (all[stone.key] || 0) + stone.qty
      steps.push({ next, ...stone, short: Math.max(0, all[stone.key] - (stock[stone.key] || 0)) })
    }
    plan.push({ item, plus, steps })
  }
  return { plan, list: Object.entries(all).map(([key, qty]) => ({ key, qty, have: stock[key] || 0 })) }
}

export function updateHistory(journal, ch, when) {
  const history = (journal.history ??= {})
  const record = (history[ch.key] ??= { entries: [], counts: {} })
  const counts = {}
  for (const item of ch.items) {
    const key = item.kind + item.id
    counts[key] = (counts[key] || 0) + item.qty
  }
  const before = record.entries[0]
  const gear = ch.equipped.map((x) => x.slot + '|' + x.kind + x.id).sort()
  const diff = []
  if (before)
    for (const id of new Set([...Object.keys(counts), ...Object.keys(record.counts)])) {
      const n = (counts[id] || 0) - (record.counts[id] || 0)
      if (n) diff.push([id, n])
    }
  if (
    before &&
    before.level === ch.level &&
    before.stats.join() === ch.stats.join() &&
    gear.join() === before.gear.join() &&
    !diff.length &&
    Math.abs(ch.seconds - before.seconds) < 900
  )
    return false
  if (before?.when === when) return false
  record.entries.unshift({
    when,
    level: ch.level,
    stats: ch.stats,
    gear,
    seconds: ch.seconds,
    runes: ch.runes,
    items: ch.items.length,
    diff: diff.slice(0, 120),
  })
  record.entries.length = Math.min(record.entries.length, 180)
  record.counts = counts
  return true
}
