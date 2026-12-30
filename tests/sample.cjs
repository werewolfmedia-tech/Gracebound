// Hand-authored example data for UI tests. The shipped application never loads it.
const gear = (kind, id, slot = null, stored = false, qty = 1, ash = 0) => ({
  id,
  kind,
  slot,
  stored,
  qty,
  ash,
})
function character(slot, name, origin, level, stats, items) {
  return {
    key: 'sample-' + slot,
    name,
    slot,
    origin,
    level,
    stats,
    seconds: slot * 19318,
    items: items.map((i, index) => ({ ...i, sequence: index + 1, bagIndex: index, keyItem: false })),
    crimson: 7,
    cerulean: 2,
    slots: 4,
    memories: 4,
    vitals: [1200, 1270, 80, 95, 95, 101],
    runes: 21573,
    blessing: 0,
    spirit: 0,
    rune: 0,
    runeActive: false,
    spells: [],
    tears: [],
    hands: [1, 0, 0],
    quick: [],
    pouch: [],
    version: 262,
  }
}
const a = character(
  1,
  'Traveler 1',
  0,
  40,
  [23, 10, 18, 24, 19, 9, 9, 7],
  [
    gear('w', 3030003, 'R1'),
    gear('a', 1500100, 'Chest'),
    gear('w', 31130000, 'L1'),
    gear('w', 4000000, null, true),
    gear('t', 1150, 'Talisman 1'),
    gear('g', 10100, null, false, 9),
  ],
)
const b = character(
  2,
  'Ashwyn',
  2,
  121,
  [49, 15, 33, 61, 15, 7, 9, 11],
  [
    gear('w', 4000119, 'R1', false, 1, 10000),
    gear('w', 1030008, 'L1'),
    gear('w', 4000000, null, true),
    gear('a', 1500000, 'Head'),
    gear('a', 1500100, 'Chest'),
    gear('a', 1500200, 'Arms'),
    gear('a', 1500300, 'Legs'),
    gear('t', 1150, 'Talisman 1'),
    gear('t', 2180, 'Talisman 2'),
    gear('t', 2130, 'Talisman 3'),
    gear('g', 10106, null, false, 7),
    gear('g', 10107, null, false, 3),
  ],
)
b.hands = [2, 0, 0]
b.vitals = [1635, 1680, 85, 95, 130, 130]
module.exports = {
  source: 'ER0000.sl2',
  version: 262,
  saved: '2026-11-10T17:30:00.000Z',
  characters: [a, b],
  warnings: [],
}
