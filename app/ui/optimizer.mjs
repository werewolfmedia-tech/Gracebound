import {
  armorSlots,
  attack,
  loadout,
  canUse,
  bonuses,
  isCaster,
  isShield,
  ranged,
  sum,
  spellTypes,
} from './model.mjs'

// A tactical score compares gear in this particular inventory. It is not simulated damage per second.
const dexTypes = new Set([1, 9, 11, 13, 14, 15, 16, 24, 35, 37, 39, 88, 91, 92, 93, 94, 95])
const strTypes = new Set([5, 7, 17, 19, 21, 23, 28, 29, 41, 90])
const reachTypes = new Set([7, 11, 13, 15, 16, 25, 28, 29, 31, 39, 93, 94])
const ammo = { 50: 50, 51: 50, 53: 51, 55: 52, 56: 53 }
const incl = (arr, x) => arr.includes(x)
const round = (x) => Math.round(x * 10)
const compare = (a, b) => b.score - a.score || a.weight - b.weight
function pairScore(attack, weapon, two, style, origin, mode, match, casts) {
  const type = weapon.type
  const bleed = attack.bleed,
    frost = attack.status.find((x) => x[0] === 'Frost')?.[1] || 0
  const isFast = dexTypes.has(type),
    long = reachTypes.has(type),
    heavy = strTypes.has(type)
  const focus =
    style === 'sorcery' ? 'sorceryTool' : incl(['faith', 'dragon'], style) ? 'incantationTool' : null
  const spell = !!(focus && weapon.variant[focus] && casts.length)
  const familiarity =
    ([0, 2, 11].includes(origin) && heavy) ||
    ([1, 3, 7, 10].includes(origin) && isFast) ||
    ([4, 8].includes(origin) && weapon.variant.sorceryTool) ||
    ([5, 6].includes(origin) && weapon.variant.incantationTool)
  const fit =
    (style === 'heavy' && heavy) ||
    (style === 'fast' && isFast) ||
    (style === 'bleed' && bleed) ||
    (style === 'hybrid' && attack.damage.some((x) => x[0] === 'Magic')) ||
    (style === 'paladin' && weapon.req.fai) ||
    (style === 'guard' && !two)
  const power = spell ? attack.cast * 2.25 : attack.ar
  const buff = 1 + (match ? 0.11 : 0) + (fit ? 0.065 : 0) + (familiarity ? 0.025 : 0)
  const status = bleed + 0.75 * frost
  if (mode === 0) return power + 0.001 * buff
  if (mode === 1) return (0.7 * power + 0.28 * status + (heavy ? 18 : 0) + (long ? 18 : 0)) * buff
  if (mode === 3)
    return (power * 0.83 + status * 0.85 + (long ? 65 : 0) + (isFast ? 42 : 0) + (two ? 16 : 0)) * buff
  return (power + status * 0.65 + (isFast ? 25 : 0) + (heavy ? 22 : 0)) * buff
}

function usableSpells(ch, item, pool, goal) {
  if (!isCaster(item)) return []
  let available = ch.memories
  return pool
    .filter(
      (i) =>
        ((i.c === 'Sorcery' && item.variant.sorceryTool) ||
          (i.c === 'Incantation' && item.variant.incantationTool)) &&
        canUse(i, ch.stats) &&
        i.fp <= ch.vitals[3],
    )
    .sort(
      (a, b) =>
        Number(goal.has(b.key)) - Number(goal.has(a.key)) ||
        Number(!!b.slot) - Number(!!a.slot) ||
        a.fp - b.fp,
    )
    .filter((i) => {
      if (available < i.slots) return false
      available -= i.slots
      return true
    })
}
function chooseSupport(ch, pool, primary, mode, style, goal, two) {
  if (two || ranged(primary)) return null
  const tools = pool
    .filter(
      (i) =>
        isCaster(i) && i.idx !== primary.idx && canUse(i, ch.stats) && usableSpells(ch, i, pool, goal).length,
    )
    .map((i) => ({ i, score: attack(i, ch.stats)?.cast + (goal.has(i.key) ? 35 : 0), weight: i.w }))
    .sort(compare)
  if (
    incl(['hybrid', 'dragon', 'faith', 'sorcery', 'paladin'], style) &&
    tools.length &&
    !isCaster(primary) &&
    mode !== 1
  )
    return tools[0].i
  if (mode === 0 || mode === 3) return null
  const shields = pool
    .filter((i) => isShield(i) && canUse(i, ch.stats))
    .map((i) => ({
      i,
      weight: i.w,
      score:
        (i.guard?.[0] ?? (i.type === 65 ? 55 : 85)) * 0.6 +
        (i.guard?.[1] ?? (i.type === 65 ? 35 : i.type === 67 ? 48 : 60)) +
        0.6 * i.plus -
        i.w * (mode === 1 ? 0.5 : 2) +
        (goal.has(i.key) ? 6 : 0),
    }))
    .sort(compare)
  return shields[0]?.i || null
}

function talismanScore(t, mode, weapon, two, main, shield, goal, stats, pool) {
  const id = t.base,
    pvp = mode === 3,
    survive = mode === 1,
    damage = mode === 0
  const cast = main?.variant?.sorceryTool,
    faith = main?.variant?.incantationTool
  const physical = weapon.damage.some((x) => x[0] === 'Physical')
  const def = survive ? 1.55 : pvp ? 0.8 : damage ? 0.22 : 1
  const offense = damage ? 1.6 : survive ? 0.35 : 1
  let value = 0,
    reason = ''
  function set(score, text) {
    value = score
    reason = text
  }
  if ([1000, 1001, 1002, 7000].includes(id))
    set(def * (50 + [1000, 1001, 1002, 7000].indexOf(id) * 8), 'More maximum HP')
  if ([1020, 1021, 1022, 7020].includes(id)) set(def * 35, 'Larger stamina pool')
  if ([1030, 1031, 1032].includes(id))
    set((22 + (id - 1030) * 4) * (stats[2] < 35 ? 1.7 : 0.5), 'More equip capacity')
  if ([1040, 1041, 1042].includes(id)) set(def * (56 + (id - 1040) * 10), 'HP, stamina and equip load')
  if ([1150, 7030].includes(id)) set((id === 7030 ? 83 : 70) * (damage ? 0.6 : 1), 'Faster stamina recovery')
  if (id === 1210) set(pvp ? 120 : 54 * def, 'Higher effective poise')
  if ([1230, 1231].includes(id) && !isCaster(main))
    set((id === 1231 ? 88 : 63) * offense, 'Stronger weapon skills')
  if ([2080, 2081, 1250].includes(id) && dexTypes.has(main.type))
    set((id === 2081 ? 78 : 64) * offense, 'Rewards successive hits')
  if (id === 2160 && weapon.bleed) set(92 * offense, 'Power after blood loss nearby')
  if (id === 2180 && !isCaster(main) && !ranged(main))
    set((strTypes.has(main.type) ? 70 : 48) * offense, 'Stronger jump attacks')
  if (id === 2130 && physical && !isCaster(main) && !ranged(main))
    set((strTypes.has(main.type) ? 67 : 35) * offense, 'Stronger charged attacks')
  if (id === 2060 && [15, 16, 25, 28, 29, 93].includes(main.type))
    set((pvp ? 83 : 64) * offense, 'Stronger thrust counters')
  if (id === 2090 && main.type === 1) set(68 * offense, 'Stronger critical hits')
  if (id === 2050) set((pvp ? 30 : 70) * offense, 'Higher attack at full HP')
  if (id === 4090) set(61 * def, 'Protection at full HP')
  if (id === 4100 && isShield(shield)) set(80 * def, 'Lower guard stamina cost')
  if (id === 2200 && isShield(shield)) set(58 * offense, 'Boosts guard counters')
  if (id === 8040 && two && !main.variant.paired && !ranged(main))
    set(97 * offense, 'Boosts two-handed weapon attacks')
  if ([4000, 4001, 4002, 4003].includes(id))
    set((pvp ? 18 : 62 + (id - 4000) * 12) * def, 'Physical damage negation')
  if ([4050, 4051, 4052, 7130].includes(id))
    set((pvp ? 29 : 47 + [4050, 4051, 4052, 7130].indexOf(id) * 6) * def, 'Elemental damage negation')
  if ([5000, 7140].includes(id) && !pvp) set((id === 5000 ? 50 : 66) * def, 'More healing per crimson flask')
  if ([3000, 3001].includes(id) && cast) set((id === 3001 ? 91 : 72) * offense, 'Stronger sorceries')
  if ([3040, 3050].includes(id) && faith) set((id === 3050 ? 91 : 72) * offense, 'Stronger incantations')
  if (id === 3070 && (cast || faith) && stats[4] < 70) set(pvp ? 94 : 65, 'Faster casting')
  if (id === 6020 && !cast && !faith) set(40, 'Lower skill FP use')
  if ([2150, 8070].includes(id) && ranged(main)) set(90 * offense, 'More projectile damage')
  if (id === 5020) set(26 * def, 'Passive healing')
  if (id === 5030 && !pvp) set(38 * def, 'Heal on enemy defeats')
  if ([1060, 1070, 1080, 1090, 8020].includes(id)) {
    const delta = attack(main, bonuses(stats, [t]).stats, two)
    const gain = delta.ar - weapon.ar + delta.cast - weapon.cast
    if (gain > 0) set(Math.min(89, 30 + gain * 2) * offense, '+' + gain + ' combined attack and scaling')
  }
  if (id >= 2000 && id <= 2030 && damage) {
    const type = ['Magic', 'Lightning', 'Fire', 'Holy'][(id - 2000) / 10]
    if (weapon.damage.some((x) => x[0] === type)) set(80, type + ' boost, reduced physical defense')
  }
  if (id === 1110 && mode === 2) set(4, 'More runes per defeat')
  // Never recommend breakable, purely cosmetic or aggro-increasing accessories as filler.
  if (value && goal.has(t.key)) value += 7
  if (id === 1250 && pool.some((i) => i.base === 2081 && i.kind === 't')) value += 3
  return { i: t, score: value, weight: t.w, reason }
}
function talismans(ch, pool, mode, attack, two, main, support, goal) {
  const ranked = pool
    .filter((i) => i.kind === 't' && i.w != null)
    .map((i) => talismanScore(i, mode, attack, two, main, support, goal, ch.stats, pool))
    .filter((x) => x.score > 0)
    .sort(compare)
  const groups = new Set()
  return ranked
    .filter(({ i }) => {
      if (groups.has(i.family)) return false
      groups.add(i.family)
      return true
    })
    .slice(0, ch.slots)
}

// Dynamic programming selects one piece per body slot for each possible
// weight in tenths. Lower-weight states dominating a heavier state are retained.
function armorFrontier(pool, mode, goal) {
  const pv = mode === 3
  const armor = pool.filter((i) => i.kind === 'a' && i.defense)
  let frontier = [{ score: 0, weight: 0, items: [] }]
  for (const slot of armorSlots) {
    const seen = new Set(),
      opts = [{ item: null, weight: 0, score: 0 }]
    for (const item of armor) {
      if (item.c !== slot || seen.has(item.key)) continue
      seen.add(item.key)
      // Negative log of damage taken adds across armor pieces.
      const block = sum(item.defense.map((v, i) => -Math.log(1 - v / 100) * (i < 4 ? 1.5 : 1))) * 100
      const score = block + item.p * (pv ? 5 : mode === 1 ? 1.6 : 1) + (goal.has(item.key) ? 4 : 0)
      opts.push({ item, weight: round(item.w), score })
    }
    const best = []
    for (const prev of frontier)
      for (const option of opts) {
        const weight = prev.weight + option.weight,
          score = prev.score + option.score
        if (best[weight] && best[weight].score >= score) continue
        best[weight] = { score, weight, items: option.item ? [...prev.items, option.item] : prev.items }
      }
    let high = -1
    frontier = best.filter((state) => {
      if (state.score <= high) return false
      high = state.score
      return true
    })
  }
  return frontier
}
export function optimize(ch, build, options = {}) {
  const { mode = 2, stored = false, hand = 'auto', roll = 'Medium', pin = null } = options
  const pool = ch.items.filter((i) => !i.stored || stored)
  const goal = new Set(build.gear.map((g) => g.key))
  const gear = armorFrontier(pool, mode, goal)
  const limit = { Light: 0.3, Medium: 0.7, Heavy: 1 }[roll] || 0.7
  const seen = new Set(),
    out = []
  const candidates = pool
    .filter((x) => x.variant && !isShield(x) && x.type !== 87 && x.w != null)
    .sort((a, b) => Number(a.stored) - Number(b.stored) || Number(!!b.slot) - Number(!!a.slot))
  for (const main of candidates) {
    if (pin != null && main.idx !== pin) continue
    if (seen.has(main.id)) continue
    seen.add(main.id)
    const shot = ranged(main)
      ? pool
          .filter((i) => i.c === 'Ammunition' && Math.floor(i.base / 1e6) === ammo[main.type])
          .sort((a, b) => b.qty - a.qty)[0]
      : null
    if (ranged(main) && !shot) continue
    const casts = usableSpells(ch, main, pool, goal)
    if (isCaster(main) && !casts.length && ![3, 15].includes(main.type) && pin == null) continue
    const requiredTwo = [50, 51, 53, 56].includes(main.type)
    if (requiredTwo && hand === 'one') continue
    const holds = requiredTwo ? [true] : hand === 'one' ? [false] : hand === 'two' ? [true] : [false, true]
    let best = null
    for (const two of holds) {
      const base = attack(main, ch.stats, two)
      if (!base?.valid) continue
      const support = chooseSupport(ch, pool, main, mode, build.style, goal, two)
      const supportChoices = support ? [support, null] : [null]
      for (const off of supportChoices) {
        const accessories = talismans(ch, pool, mode, base, two, main, off, goal)
        const core = off ? [main, off] : [main]
        for (let count = accessories.length; count >= 0; count--) {
          const picks = accessories.slice(0, count)
          const first = [...core, ...picks.map((o) => o.i)]
          const effect = bonuses(ch.stats, first)
          const budget = Math.ceil(effect.limit * limit * 10 - 1e-7) - 1 - round(sum(first.map((i) => i.w)))
          const suit = gear.findLast((x) => x.weight <= budget)
          if (!suit) continue
          const weapon = attack(main, effect.stats, two)
          const set = [...core, ...suit.items, ...picks.map((o) => o.i)]
          const power = pairScore(weapon, main, two, build.style, ch.origin, mode, goal.has(main.key), casts)
          const guard = off ? (isShield(off) ? [0, 155, 33, 0][mode] : [0, 12, 45, 22][mode]) : 0
          const cloth = suit.score * [0.0001, 1.2, 0.24, 0.42][mode]
          const bonus = sum(picks.map((o) => o.score)) * [0.0001, 0.36, 0.23, 0.2][mode]
          const weight = round(sum(set.map((i) => i.w))) / 10
          const score =
            power * [1, 0.38, 1, 1][mode] + cloth + bonus + guard - (mode === 3 ? weight * 0.55 : 0)
          if (!best || score > best.score) {
            best = {
              main,
              off,
              shot,
              two,
              weapon,
              gear: set,
              wear: loadout(ch.stats, set),
              picks,
              score,
              weight,
              spells: casts.length ? casts : usableSpells(ch, off, pool, goal),
            }
          }
          // Medium and light budgets may gain a complete piece by dropping an accessory.
          if (count === 0 || suit === gear.at(-1)) break
        }
      }
    }
    if (best) out.push(best)
  }
  return out.sort(compare)
}
