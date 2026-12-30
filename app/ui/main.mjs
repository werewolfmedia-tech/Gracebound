import { builds, attrs } from './builds.mjs'
import {
  setup,
  DB,
  hydrate,
  origin,
  defaultBuild,
  minimums,
  progress,
  updateHistory,
  makeItem,
  fmt,
  cap,
  isCaster,
  isShield,
} from './model.mjs'
import { optimize } from './optimizer.mjs'
import * as v from './views.mjs'
import { icon } from './icons.mjs'
import { guide, loadNotices } from './help.mjs'

const $ = (q) => document.querySelector(q)
const view = $('#view'),
  dialog = $('#dialog')
const host = window.chrome?.webview
const send = (type, props = {}) => host?.postMessage({ type, ...props })
const filters = () => ({ group: '', where: 'all', sort: 'equipped', q: '', page: 0, usable: false })
const controls = () => ({ mode: 2, hand: 'auto', roll: 'Medium', stored: false })
const s = {
  page: 'overview',
  journal: {},
  info: {},
  filter: filters(),
  query: '',
  buildTag: '',
  expanded: false,
  chars: [],
  pin: null,
  sim: null,
  error: null,
  goal: null,
  testing: false,
  reported: false,
}
let toastTimer
function toast(text) {
  const t = $('#toast')
  t.textContent = text
  t.className = 'shown'
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (t.className = ''), 4200)
}
function persist() {
  send('persist', { value: s.journal })
}
function fail(e) {
  const message = String(e?.stack || e)
  console.error(message)
  if (s.testing) send('failure', { message })
  toast('Could not finish that action. ' + (e?.message || message))
}
window.addEventListener('error', (e) => fail(e.error || e.message))
window.addEventListener('unhandledrejection', (e) => fail(e.reason))
const pages = {
  overview: v.dashboard,
  inventory: v.inventory,
  optimizer: v.optimizer,
  builds: v.library,
  progress: v.route,
  simulator: v.simulator,
  history: v.history,
  settings: v.settings,
  equipped: (s) => v.inventory(s, true),
}
function prepare() {
  if (!s.ch) return
  const saved = (s.journal.profiles[s.ch.key] ??= { ...controls() })
  s.prefs = saved
  s.builds = [...s.journal.custom, ...builds]
  s.goal = s.builds.find((b) => b.id === saved.goal) || defaultBuild(s.ch)
}
function render(restore = false) {
  prepare()
  const el = document.activeElement,
    id = el?.id
  const start = el?.selectionStart,
    end = el?.selectionEnd
  const old = $('#shell').scrollTop
  v.chrome(s)
  let warning = ''
  if (s.ch && s.error)
    warning = `<div class="note warn">${icon('info')}<span>Showing the last valid save. ${v.esc(s.error)}</span></div>`
  else if (s.save?.warnings.length)
    warning = `<div class="note warn">${v.esc(s.save.warnings.join(' '))}</div>`
  if (s.ch && s.page === 'simulator') s.sim ??= v.simState(s.ch)
  view.innerHTML = warning + (!s.ch && s.page !== 'settings' ? v.noSave(s) : pages[s.page](s))
  $('#shell').scrollTop = restore ? old : 0
  if (restore && id && !dialog.open) {
    const target = document.getElementById(id)
    target?.focus({ preventScroll: true })
    if (start != null && target?.setSelectionRange) target.setSelectionRange(start, end)
  }
}
function navigate(page) {
  if (!pages[page]) return
  dialog.close()
  s.page = page
  render()
}
function select(key) {
  s.ch = s.chars.find((c) => c.key === key) || s.chars.reduce((a, b) => (a.seconds > b.seconds ? a : b))
  s.journal.selected = s.ch.key
  s.filter = filters()
  s.sim = null
  s.pin = null
  s.expanded = false
  s.draft = null
  s.query = ''
  s.buildTag = ''
  prepare()
}
function modal(title, html, style = '', inspected = null) {
  s.inspected = inspected
  dialog.className = style
  dialog.innerHTML = `<div class="sectionTitle"><h2>${title}</h2>${v.btn('close', icon('close'), 'iconButton', '', 'Close dialog')}</div>${html}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function track(id) {
  s.prefs.goal = id
  s.expanded = false
  persist()
  navigate('progress')
  toast('Tracking ' + s.goal.name + ' for ' + s.ch.name)
}
function draftStatus() {
  const p = progress(s.ch, s.draft)
  const required = p.gear.flatMap(({ item }) => Object.entries(item.req))
  const gaps = Object.fromEntries(
    ['str', 'dex', 'int', 'fai', 'arc']
      .map((key, i) => [
        key,
        Math.max(0, ...required.filter(([k]) => k === key).map(([, val]) => val)) - p.target[i + 3],
      ])
      .filter(([, d]) => d > 0),
  )
  $('#draftWarnings').innerHTML = Object.keys(gaps).length
    ? '<div class="note">One-handed requirements exceed these targets by ' +
      Object.entries(gaps)
        .map(([k, n]) => k.toUpperCase() + ' ' + n)
        .join(' · ') +
      v.btn('meet', 'Raise targets', 'link') +
      '</div>'
    : ''
  $('#draftCost').textContent =
    `${p.left} more levels · ${fmt(p.cost)} runes · Level ${p.projected} without rebirth`
}
function drawDraftItems() {
  $('#draftGear').innerHTML = v.draftGear(s)
  $('#draftResults').innerHTML = v.draftResults(s, $('#draftSearch').value)
  draftStatus()
}
function editor(id, items, stats) {
  const b = s.builds.find((b) => b.id === id)
  const fresh = { name: '', summary: '', stats: [...s.ch.stats], gear: [], style: 'balanced' }
  const copy = b ? structuredClone(b) : fresh
  if (copy.tag !== 'Custom') {
    copy.id = crypto.randomUUID()
    copy.origin = s.ch.origin
    if (copy.name) copy.name += ' · Custom'
  }
  copy.tag = 'Custom'
  copy.stats = stats ? [...stats] : minimums(s.ch, copy)
  if (items) copy.gear = items
  s.draft = copy
  modal(b ? 'Customize build' : 'New build', v.editor(s), 'large')
  drawDraftItems()
  $('#draftName').focus()
}
function include(g) {
  const list = s.draft.gear
  const at = list.findIndex((x) => x.key === g.key)
  if (at >= 0) list[at] = g
  else list.push(g)
  $('#draftSearch').value = ''
  drawDraftItems()
}
function finishDraft() {
  if (!$('#editor').reportValidity()) return
  const b = s.draft
  b.name = $('#draftName').value.trim()
  if (!b.name) {
    $('#draftName').focus()
    return
  }
  b.style = $('#draftStyle').value
  b.summary = $('#draftNotes').value.trim() || 'Custom equipment and attribute targets.'
  b.focus = v.styles[b.style]
  s.journal.custom = [b, ...s.journal.custom.filter((x) => x.id !== b.id)]
  track(b.id)
}
function simFrom(gear, stats, two = false) {
  s.sim = v.simState(s.ch, [])
  s.sim.stats = [...stats]
  s.sim.two = two
  const slots = []
  const talismanSlots = Array.from({ length: s.ch.slots }, (_, i) => 6 + i)
  const weaponSlots = [0, 1, ...Array.from({ length: 4 }, (_, i) => 6 + s.ch.slots + i)]
  for (const goal of gear) {
    const item = makeItem(goal.key)
    let at = -1
    if (item.variant) at = weaponSlots.find((n) => !slots.includes(n)) ?? -1
    if (item.kind === 'a') at = ['Head', 'Chest', 'Arms', 'Legs'].indexOf(item.c) + 2
    if (item.kind === 't') at = talismanSlots.find((n) => !slots.includes(n)) ?? -1
    if (at < 0 || at >= s.sim.items.length || slots.includes(at)) continue
    slots.push(at)
    s.sim.items[at] = { key: goal.key, plus: goal.plus ?? 0, aff: goal.aff ?? 0 }
  }
}
const fromToken = (str) => {
  const [key, plus, aff] = str.split(':')
  return { key, plus: +plus || 0, aff: aff ? +aff : null }
}
function press(action, id) {
  const index = +id
  switch (action) {
    case 'help':
      modal('Quick start', guide(s), 'large')
      break
    case 'notices':
      modal('Credits & licenses', '<p id="loadingNotices">Opening bundled notices…</p>', 'large')
      loadNotices().then((content) => {
        if (dialog.open && $('#loadingNotices')) modal('Credits & licenses', content, 'large')
      }).catch(fail)
      break
    case 'close':
      dialog.close()
      break
    case 'nav':
      navigate(id)
      break
    case 'refresh':
    case 'backup':
    case 'folder':
    case 'choose':
    case 'discover':
      send(action)
      break
    case 'characters':
      modal('Switch character', v.picker(s), 'large')
      break
    case 'character':
      select(id)
      persist()
      navigate('overview')
      break
    case 'equipped':
      s.filter = filters()
      navigate('equipped')
      break
    case 'item':
      modal('Item details', v.details(s, s.ch.items[index]), '', index)
      break
    case 'catalog': {
      const g = fromToken(id)
      modal('Item details', v.details(s, makeItem(g.key, g.plus, g.aff ?? 0)))
      break
    }
    case 'resetFilters':
      s.filter = filters()
      render()
      break
    case 'page':
      s.filter.page += index
      render()
      break
    case 'mode':
      s.prefs.mode = index
      persist()
      render(true)
      break
    case 'pin':
      s.pin = index
      if (s.ch.items[index]?.stored) {
        s.prefs.stored = true
        persist()
      }
      navigate('optimizer')
      break
    case 'unpin':
      s.pin = null
      render()
      break
    case 'resetOptimizer':
      Object.assign(s.prefs, controls())
      s.pin = null
      persist()
      render()
      break
    case 'buildTag':
      s.buildTag = id
      render()
      break
    case 'track':
      track(id)
      break
    case 'preview':
      modal(
        'Build details',
        v.preview(
          s,
          s.builds.find((x) => x.id === id),
        ),
      )
      break
    case 'edit':
      editor(id)
      break
    case 'addGoal': {
      const copy = fromToken(id)
      editor(s.goal.id)
      include(copy)
      break
    }
    case 'delete':
      modal(
        'Delete custom build?',
        `<p>This removes the goal from the library. Characters tracking it will return to their class preset.</p><div class="actions">${v.btn('confirmDelete', 'Delete build', 'ghost danger', id)}${v.btn('close', 'Cancel', 'gold')}</div>`,
      )
      break
    case 'confirmDelete':
      s.journal.custom = s.journal.custom.filter((x) => x.id !== id)
      for (const p of Object.values(s.journal.profiles)) if (p.goal === id) delete p.goal
      persist()
      navigate('builds')
      break
    case 'include':
      include({ key: id, plus: 0, aff: null })
      break
    case 'meet': {
      for (const g of s.draft.gear) {
        const item = makeItem(g.key, g.plus, g.aff || 0)
        for (const [k, n] of Object.entries(item.req)) {
          const i = 3 + ['str', 'dex', 'int', 'fai', 'arc'].indexOf(k)
          s.draft.stats[i] = Math.max(s.draft.stats[i], n)
          dialog.querySelector('[data-stat="' + i + '"]').value = s.draft.stats[i]
        }
      }
      draftStatus()
      break
    }
    case 'remove':
      s.draft.gear.splice(index, 1)
      drawDraftItems()
      break
    case 'up':
      s.draft.gear.splice(index - 1, 0, ...s.draft.gear.splice(index, 1))
      drawDraftItems()
      break
    case 'saveDraft':
      finishDraft()
      break
    case 'expand':
      s.expanded = !s.expanded
      render(true)
      break
    case 'simBase':
      s.sim = v.simState(s.ch)
      render()
      break
    case 'simGoal': {
      const items = s.goal.gear.map((g) => makeItem(g.key, g.plus, g.aff ?? 0))
      const arms = items.filter((i) => i.variant).reverse()
      const magic = ['sorcery', 'faith', 'dragon'].includes(s.goal.style)
      const first = arms.find((x) => !isShield(x) && isCaster(x) === magic) || arms[0]
      const shield = arms.find((x) => x !== first && isShield(x))
      const tool = arms.find((x) => x !== first && isCaster(x))
      const second = shield || tool || arms.find((x) => x !== first)
      // Acquisition order is not hand order. Earlier weapon milestones are
      // stepping stones, and would unfairly inflate the final kit's weight.
      const wear = items.filter((i) => i.kind === 'a' || i.kind === 't').reverse()
      const families = new Set()
      const preview = [
        first,
        second,
        ...wear.filter((i) => {
          if (i.kind !== 't') return true
          if (families.has(i.family)) return false
          families.add(i.family)
          return true
        }),
      ].filter(Boolean)
      simFrom(preview, minimums(s.ch, s.goal), !second && s.goal.style === 'heavy')
      s.sim.note =
        'Goal preview prioritizes later gear milestones, one pair of weapons and your unlocked talisman slots. Spells, skills and earlier upgrades remain on the checklist.'
      render()
      break
    }
    case 'simDraft':
      editor(
        'new',
        s.sim.items
          .filter(Boolean)
          .map((x) => ({ ...x }))
          .filter((x, n, all) => all.findIndex((y) => y.key === x.key) === n),
        s.sim.stats,
      )
      break
    case 'simulateItem':
      s.sim = v.simState(s.ch)
      s.sim.items[0] = fromToken(id)
      navigate('simulator')
      break
    case 'simulateKit': {
      const top = optimize(s.ch, s.goal, { ...s.prefs, pin: s.pin })[0]
      simFrom(top.gear, s.ch.stats, top.two)
      navigate('simulator')
      break
    }
  }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('button[data-do]')
  if (el) {
    e.preventDefault()
    press(el.dataset.do, el.dataset.id)
  } else if (e.target === dialog) {
    const box = dialog.getBoundingClientRect()
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
      dialog.close()
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if (e.target.id === 'editor') finishDraft()
})
document.addEventListener('input', (e) => {
  const t = e.target
  if (t.id === 'filterQuery') {
    s.filter.q = t.value
    s.filter.page = 0
    render(true)
  }
  if (t.id === 'buildQuery') {
    s.query = t.value
    render(true)
  }
  if (t.id === 'draftSearch') $('#draftResults').innerHTML = v.draftResults(s, t.value)
  if (t.dataset.stat != null) {
    const num = cap(Math.trunc(+t.value), +t.min, 99)
    if (t.closest('dialog')) {
      s.draft.stats[+t.dataset.stat] = num
      draftStatus()
    } else {
      s.sim.stats[+t.dataset.stat] = num
      $('#simValues').innerHTML = v.simValues(s)
    }
  }
})
document.addEventListener('change', (e) => {
  const t = e.target,
    d = t.dataset,
    val = t.type === 'checkbox' ? t.checked : t.value
  if (d.stat != null) t.value = cap(Math.trunc(+val), +t.min, 99)
  if (d.filter) {
    s.filter[d.filter] = val
    s.filter.page = 0
    render(true)
  }
  if (d.pref) {
    s.prefs[d.pref] = val
    persist()
    render(true)
  }
  if (t.id === 'pin') {
    s.pin = val === '' ? null : +val
    render(true)
  }
  if (t.id === 'spoilers') {
    s.journal.spoiler = val
    persist()
    render(true)
  }
  if (t.id === 'autoBackup') send('automatic', { enabled: val })
  if (d.plus != null) {
    s.draft.gear[+d.plus].plus = +val
    draftStatus()
  }
  if (d.aff != null) {
    s.draft.gear[+d.aff].aff = val === '' ? null : +val
    draftStatus()
  }
  if (t.id === 'two') {
    s.sim.two = val
    $('#simValues').innerHTML = v.simValues(s)
  }
  if (d.gear != null) {
    const best = s.ch.items.filter((i) => i.key === val).sort((a, b) => b.plus - a.plus)[0]
    const already = s.sim.items.findIndex((i, k) => k !== +d.gear && i?.key === val)
    if (already !== -1 && +d.gear >= 2 && +d.gear < 6 + s.ch.slots) {
      toast('This piece is already in the preview.')
      render(true)
      return
    }
    s.sim.items[+d.gear] = val ? { key: val, plus: best?.plus || 0, aff: best?.aff || 0 } : null
    render(true)
  }
  if (d.upgrade != null) {
    s.sim.items[+d.upgrade].plus = +val
    $('#simValues').innerHTML = v.simValues(s)
  }
  if (d.infusion != null) {
    s.sim.items[+d.infusion].aff = +val
    $('#simValues').innerHTML = v.simValues(s)
  }
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'F1') {
    e.preventDefault()
    if (!dialog.open) press('help')
  }
  if (e.key === 'F5') {
    e.preventDefault()
    send('refresh')
  }
  if (e.ctrlKey && e.key.toLowerCase() === 'f' && !dialog.open && s.ch) {
    e.preventDefault()
    navigate('inventory')
    $('#filterQuery')?.select()
  }
})
function receive(d) {
  if (d.type === 'init') {
    s.version = d.version
    s.testing = d.testing
    s.emptyTest = d.emptyTest
    s.watchTest = d.watchTest
    s.journal = { profiles: {}, custom: [], history: {}, spoiler: false, ...(d.journal || {}) }
  }
  if (d.type === 'info') {
    s.info = d
    if (s.page === 'settings') render(true)
  }
  if (d.type === 'notice') toast(d.message)
  if (d.type === 'waiting' && s.error !== d.message) {
    s.error = d.message
    render(true)
    if (s.testing && s.emptyTest && !s.reported) {
      s.reported = true
      Promise.all([loadNotices(), document.fonts.ready]).then(([content]) => {
        const credits = document.createElement('template')
        credits.innerHTML = content
        const count = credits.content.querySelectorAll('.license pre').length
        if (count !== 8 || !$('.welcome [data-do="choose"]') || !$('.welcome [data-do="help"]') || s.ch) {
          throw Error('Incomplete first-launch screen or notices')
        }
        send('verified', { report: { characters: 0, title: $('.welcome h2').textContent, notices: count, version: s.version } })
      }).catch(fail)
    }
  }
  if (d.type !== 'snapshot') return
  const fresh = !s.ch,
    previous = s.ch?.key
  const old = s.save,
    wasWaiting = s.error
  const selectedRow = (save) => save?.characters.find((c) => c.key === previous)
  const inventoryChanged =
    JSON.stringify(selectedRow(old)?.items) !== JSON.stringify(selectedRow(d.save)?.items)
  const currentBefore = s.ch
  s.save = d.save
  s.error = null
  s.chars = d.save.characters.map(hydrate)
  const selected = s.chars.find((x) => x.key === previous)
  if (!selected) {
    select(s.journal.selected)
    dialog.close()
    s.page = 'overview'
  } else {
    // Re-index an owned weapon by its acquisition record, even after reinforcement
    // or a move into the chest. Never silently switch to whatever replaced its row.
    const rematch = (old) =>
      old && selected.items.find((i) => i.key === old.key && i.sequence === old.sequence)
    if (s.pin != null) s.pin = rematch(currentBefore.items[s.pin])?.idx ?? null
    s.ch = selected
    if (dialog.open && s.inspected != null) {
      const oldItem = currentBefore.items[s.inspected]
      const match = rematch(oldItem)
      if (match) {
        if (
          currentBefore.stats.join() !== selected.stats.join() ||
          match.idx !== oldItem.idx ||
          match.id !== oldItem.id ||
          match.qty !== oldItem.qty ||
          match.stored !== oldItem.stored ||
          match.slot !== oldItem.slot ||
          match.ash !== oldItem.ash
        )
          modal('Item details', v.details(s, match), '', match.idx)
      } else {
        dialog.close()
        toast('That item is no longer in this inventory.')
      }
    }
  }
  let changed = false
  for (const ch of s.chars) changed = updateHistory(s.journal, ch, d.save.saved) || changed
  if (changed || fresh || !selected) persist()
  prepare()
  if (dialog.open && $('#draftCost')) draftStatus()
  const fields = [
    'spells',
    'hands',
    'quick',
    'pouch',
    'tears',
    'memories',
    'slots',
    'rune',
    'runeActive',
    'blessing',
    'spirit',
    'crimson',
    'cerulean',
  ]
  const accessoriesChanged = fields.some((k) => String(currentBefore?.[k]) !== String(s.ch[k]))
  if (
    fresh ||
    wasWaiting ||
    !selected ||
    changed ||
    d.refresh ||
    inventoryChanged ||
    accessoriesChanged ||
    currentBefore.runes !== s.ch.runes ||
    currentBefore.vitals.join() !== s.ch.vitals.join() ||
    currentBefore.name !== s.ch.name
  ) {
    render(!fresh && !!selected)
  } else if (old.saved !== s.save.saved) {
    v.chrome(s)
    if (s.page === 'overview' && Math.floor(currentBefore.seconds / 60) !== Math.floor(s.ch.seconds / 60))
      render(true)
  }
  if (!fresh && d.refresh) toast('Save checked · ' + s.chars.length + ' characters')
  if (s.testing && (!s.reported || s.watchTest)) {
    s.reported = true
    Promise.all([
      document.fonts.ready,
      ...['valley', 'portraits', 'equipment', 'charms'].map((name) => {
        const i = new Image()
        i.src = name + '.png'
        return i.decode()
      }),
    ])
      .then(() => {
        send('verified', {
          report: {
            characters: s.chars.length,
            version: s.save.version,
            goal: s.goal.id,
            title: $('#top h1').textContent,
            attributes: document.querySelectorAll('.attr').length,
            items: s.ch.items.length,
            builds: s.builds.length,
            local: location.origin,
            viewport: [innerWidth, innerHeight],
          },
        })
      })
      .catch(fail)
  }
}
try {
  const response = await fetch('catalog.json')
  setup(await response.json())
  if (!host) throw Error('Open Gracebound.exe to connect the Windows save reader.')
  host.addEventListener('message', (e) => {
    try {
      receive(e.data)
    } catch (error) {
      fail(error)
    }
  })
  send('ready')
} catch (err) {
  view.textContent = err.message
  send('failure', { message: err.stack })
}
