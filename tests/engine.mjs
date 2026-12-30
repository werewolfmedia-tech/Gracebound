import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { builds, origins, hints, modes } from '../app/ui/builds.mjs'
import * as m from '../app/ui/model.mjs'
import { optimize } from '../app/ui/optimizer.mjs'
import { simState } from '../app/ui/views.mjs'
import { effects } from '../app/ui/talismans.mjs'
m.setup(JSON.parse(readFileSync('app/ui/catalog.json')))

assert.deepEqual(
  origins.map((c) => m.sum(c.stats) - 79),
  [9, 8, 7, 5, 6, 7, 10, 9, 9, 1, 7, 10],
)
assert.equal(m.levelCost(1), 673)
assert.equal(m.levelCost(9), 811)
assert.equal(m.levelCost(712), 8879348)
assert.equal(m.levelCost(713), 0)
assert.equal(m.sum(Array.from({ length: 712 }, (_, k) => m.levelCost(k + 1))), 1692566842)
assert.equal(modes.length, 4)
for (const [key, row] of Object.entries(m.DB.items))
  if (key.startsWith('t')) assert.ok(effects[+key.slice(1)], row.n + ' lacks effect')
assert.notEqual(m.DB.items.t3000.family, m.DB.items.t3001.family)
assert.equal(m.DB.items.t1150.family, m.DB.items.t7030.family)
assert.equal(builds.length, 20)
assert.equal(new Set(builds.map((b) => b.id)).size, builds.length)
const fresh = (origin) => ({
  origin,
  level: m.sum(origins[origin].stats) - 79,
  stats: origins[origin].stats,
  items: [],
  equipped: [],
  seconds: 0,
  key: 'test',
  hands: [1, 0, 0],
  slots: 1,
  memories: 2,
  vitals: [400, 400, 50, 50, 85, 85],
})
for (let i = 0; i < origins.length; i++) {
  const c = fresh(i)
  assert.equal(m.defaultBuild(c).origin, i)
  for (const b of builds) {
    const p = m.progress(c, b)
    assert.equal(p.left, p.route.length)
    assert.equal(p.projected, p.baseLevel)
    assert.equal(p.cost, p.route.at(-1)?.total)
    const spent = [...c.stats]
    p.route.forEach((r, index) => {
      assert.equal(r.to, ++spent[r.attr])
      assert.equal(r.level, c.level + index + 1)
      assert.equal(r.cost, m.levelCost(r.level - 1))
    })
    assert.deepEqual(spent, p.target)
    const target = []
    for (const { goal, item } of p.gear) {
      assert.ok(m.DB.items[goal.key], b.name + ' unknown ' + goal.key)
      assert.ok(hints[goal.key], b.name + ' missing hint for ' + goal.key)
      if (item.kind === 'w') {
        assert.ok(item.variant, b.name + ' variant ' + item.title)
        assert.ok(goal.plus <= item.m, b.name + ' upgrade ' + item.title)
        assert.ok(m.attack(item, p.target))
      }
      assert.ok(m.canUse(item, p.target), b.name + ' cannot use ' + item.title)
      target.push(item)
    }
    assert.equal(m.progress({ ...c, stats: p.target, level: p.baseLevel, items: target }, b).pct, 100)
  }
}
const c = fresh(9)
const blade = m.makeItem('w4000000', 25, 1)
assert.ok(!m.canUse(blade, [10, 10, 10, 20, 12, 10, 10, 10], true))
assert.ok(m.canUse(blade, [10, 10, 10, 21, 12, 10, 10, 10], true))
const goal = { key: blade.key, plus: 25, aff: 1 }
assert.equal(m.gearStatus({ ...c, items: [m.makeItem(blade.key, 25)] }, goal).changeAffinity, true)
assert.equal(m.gearStatus({ ...c, items: [m.makeItem(blade.key, 24, 1)] }, goal).complete, false)
const stonePlan = m.stones(c, [{ goal, item: blade }])
assert.deepEqual(
  stonePlan.list.map((x) => x.qty),
  [12, 12, 12, 12, 12, 12, 12, 12, 1],
)
assert.equal(m.stoneFor(10, 9).key, 'g10200')
assert.equal(m.stoneFor(10, 10).key, 'g10168')
assert.equal(m.stoneFor(25, 26), null)
for (const [load, roll] of [
  [47.9, 'Light'],
  [48, 'Medium'],
  [111.9, 'Medium'],
  [112, 'Heavy'],
  [159.9, 'Heavy'],
  [160, 'Overloaded'],
])
  assert.equal(m.loadout([10, 10, 99, 10, 10, 10, 10, 10], [{ w: load }]).roll, roll)
const journal = {}
assert.ok(m.updateHistory(journal, c, 1))
assert.ok(!m.updateHistory(journal, { ...c, seconds: 899 }, 2))
assert.ok(m.updateHistory(journal, { ...c, seconds: 900 }, 3))
for (let i = 4; i <= 200; i++) assert.ok(m.updateHistory(journal, { ...c, seconds: i * 1000 }, i))
assert.equal(journal.history.test.entries.length, 180)
assert.equal(journal.history.test.entries[0].when, 200)
assert.deepEqual(optimize(c, builds[0]), [])
console.log(
  'PASS • 240 class / goal routes, requirements, level and material costs, upgrade and affinity checks, encumbrance thresholds, history retention',
)

if (process.argv.includes('--fixture')) {
  const save = JSON.parse(readFileSync('.work/fixture.json'))
  let kits = 0,
    nonempty = 0,
    runs = 0
  for (const ch of save.characters.map(m.hydrate)) {
    const b = m.defaultBuild(ch)
    const baseline = simState(ch)
      .items.filter(Boolean)
      .map((x) => m.makeItem(x.key, x.plus, x.aff))
    assert.equal(
      m.loadout(ch.stats, ch.equipped).weight,
      m.loadout(ch.stats, baseline).weight,
      'Weight in slot ' + ch.slot,
    )
    for (const [mode] of modes.entries())
      for (const stored of [true, false])
        for (const roll of ['Light', 'Medium', 'Heavy']) {
          const list = optimize(ch, b, { mode, stored, roll })
          runs++
          if (list.length) nonempty++
          if (roll === 'Medium' && stored) assert.ok(list.length, 'No default kit for slot ' + ch.slot)
          let score = Infinity
          for (const v of list) {
            kits++
            assert.ok(Number.isFinite(v.score) && v.score <= score)
            score = v.score
            assert.ok(v.weapon.valid && m.canUse(v.main, ch.stats, v.two))
            assert.ok(!v.off || m.canUse(v.off, ch.stats))
            assert.ok(!v.two || !v.off)
            assert.ok(v.wear.ratio < { Light: 0.3, Medium: 0.7, Heavy: 1 }[roll])
            assert.equal(v.weight, v.wear.weight)
            assert.equal(v.gear.length, new Set(v.gear.map((t) => t.idx)).size)
            assert.ok(v.picks.length <= ch.slots)
            assert.ok(m.sum(v.spells.map((s) => s.slots)) <= ch.memories)
            assert.equal(new Set(v.picks.map((p) => p.i.family)).size, v.picks.length)
            for (const i of [...v.gear, ...v.spells, v.shot].filter(Boolean)) {
              assert.equal(i, ch.items[i.idx])
              if (!stored) assert.ok(!i.stored)
            }
          }
        }
  }
  console.log(
    'PASS • ' +
      kits +
      ' ranked kits across ' +
      runs +
      ' settings, ' +
      nonempty +
      ' with eligible equipment, ' +
      save.characters.length +
      ' characters',
  )
}
