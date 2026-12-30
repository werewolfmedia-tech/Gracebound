// Optional cross-check. Run tools/build_catalog.py first to fetch pinned MIT reference sources.
import { readFileSync } from 'node:fs'
import getWeaponAttack from '../.work/elden-ring-weapon-calculator/src/calculator/calculator.ts'
import { decodeRegulationData } from '../.work/elden-ring-weapon-calculator/src/regulationData.ts'
import { setup, DB, makeItem, attack, attackTypes, weaponStats } from '../app/ui/model.mjs'

const source = JSON.parse(
  readFileSync('.work/elden-ring-weapon-calculator/public/regulation-vanilla-v1.17.js'),
)
const reference = new Map(decodeRegulationData(source).map((w) => [w.name, w]))
setup(JSON.parse(readFileSync('app/ui/catalog.json')))
let checks = 0,
  different = 0
const cases = [
  [7, 7, 7, 7, 7],
  [14, 18, 18, 10, 8],
  [28, 18, 9, 9, 7],
  [35, 42, 48, 24, 60],
  [99, 60, 30, 36, 70],
  [99, 99, 99, 99, 99],
]
for (const [id, v] of Object.entries(DB.variants)) {
  const item = makeItem('w' + (id - (id % 10000)), 0, (id % 10000) / 100)
  const weapon = reference.get(v.name)
  for (const inputs of cases)
    for (const twoHanding of [false, true])
      for (const upgradeLevel of new Set([0, Math.floor(item.m / 2), item.m])) {
        const attributes = Object.fromEntries(weaponStats.map((n, k) => [n, inputs[k]]))
        const ref = getWeaponAttack({ weapon, attributes, twoHanding, upgradeLevel })
        const ours = attack({ ...item, plus: upgradeLevel }, [10, 10, 10, ...inputs], twoHanding)
        const scores = Object.fromEntries([...ours.damage, ...ours.status])
        const diff = attackTypes.filter((n, i) => (scores[n] || 0) !== Math.floor(ref.attackPower[i] || 0))
        const casting = Math.floor(Math.max(0, ...Object.values(ref.spellScaling)))
        checks++
        if (diff.length || casting !== ours.cast || !!ref.ineffectiveAttributes.length === ours.valid) {
          if (different++ < 5)
            console.log(
              v.name,
              inputs.join('/'),
              twoHanding,
              upgradeLevel,
              diff,
              ref.attackPower,
              scores,
              casting,
              ours.cast,
            )
        }
      }
}
console.log({ checks, different })
if (different) process.exitCode = 1
