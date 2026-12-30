import { modes, attrs, attrKeys, origins, hints, affinities } from './builds.mjs'
import {
  DB,
  origin,
  levelCost,
  loadout,
  attack,
  mismatched,
  makeItem,
  hydrate,
  keyFor,
  armorSlots,
  progress,
  minimums,
  stoneFor,
  stones,
  fmt,
  fmtTime,
  cap,
  sum,
  gaps,
  label,
  requirements,
  spellTypes,
  isCaster,
  isShield,
  ranged,
} from './model.mjs'
import { optimize } from './optimizer.mjs'
import { icon, mark } from './icons.mjs'
import { effects } from './talismans.mjs'

export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
export const btn = (action, title, style = '', id = '', tip = '') =>
  `<button type="button" class="${style}" data-do="${action}" data-id="${esc(id)}" ${tip ? 'title="' + esc(tip) + '" aria-label="' + esc(tip) + '"' : ''}>${title}</button>`
const nav = (page, title, style = 'link') => btn('nav', title, style, page)
const opt = (id, val, selected) =>
  `<option value="${esc(id)}" ${String(id) === String(selected) ? 'selected' : ''}>${esc(val)}</option>`
const options = (list, current) => list.map((name, i) => opt(i, name, current)).join('')
const panel = (title, inner, extra = '', cls = '') =>
  `<section class="panel ${cls}"><div class="sectionTitle"><h2>${title}</h2>${extra}</div>${inner}</section>`
const callout = (text, kind = '') => `<div class="note ${kind}">${icon('info', 16)}<span>${text}</span></div>`
const empty = (text) => `<p class="empty">${text}</p>`
const metric = (title, value, sub = '', cls = '') =>
  `<div class="metric ${cls}"><small>${title}</small><strong>${value}</strong>${sub ? '<span>' + sub + '</span>' : ''}</div>`
const bar = (val, color = '', target = null) =>
  `<div class="bar ${color}"><i style="width:${cap(val, 0, 100)}%"></i>${target != null ? `<b style="left:${cap(target, 0, 100)}%"></b>` : ''}</div>`
const ring = (p) =>
  `<div class="ring"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="34"/><circle cx="40" cy="40" r="34" pathLength="100" stroke-dasharray="${p} 100"/></svg><span>${p}<em>%</em></span></div>`
export const portrait = (i, cls = '') =>
  `<span class="portrait ${cls}" style="--x:${((i % 4) * 100) / 3}%;--y:${Math.floor(i / 4) * 50}%"></span>`
const itemIcon = (i) => {
  if (i.kind === 'a') return 12 + Math.max(0, armorSlots.indexOf(i.c))
  if (i.kind === 't') return i.base % 20 === 0 ? 16 : 17
  if (i.kind === 'x') return 21
  if (i.kind === 'g')
    return (
      {
        'Spirit ash': 22,
        Sorcery: 20,
        Incantation: 21,
        'Crafting material': 18,
        'Upgrade material': 18,
        'Key item': 10,
        Guide: 21,
        Tool: 10,
        Cookbook: 20,
      }[i.c] ?? 23
    )
  if (isShield(i)) return 9
  if (ranged(i)) return 7
  if (i.c === 'Ammunition') return 19
  return (
    {
      1: 3,
      3: 1,
      5: 0,
      7: 0,
      9: 2,
      11: 0,
      13: 2,
      14: 11,
      15: 1,
      16: 1,
      17: 5,
      19: 5,
      21: 4,
      23: 4,
      24: 4,
      25: 6,
      28: 6,
      29: 6,
      31: 5,
      35: 14,
      37: 11,
      39: 11,
      41: 4,
      57: 8,
      59: 8,
      61: 10,
      88: 14,
      89: 23,
      90: 9,
      91: 3,
      92: 11,
      93: 1,
      94: 2,
      95: 14,
    }[i.type] ?? 1
  )
}
export function art(item, cls = '') {
  if (!item) return '<span class="art blank">' + icon('plus') + '</span>'
  if (item.kind === 't') {
    const n =
      {
        1150: 0,
        7030: 0,
        1230: 1,
        1231: 1,
        6020: 2,
        2090: 3,
        2130: 4,
        2180: 5,
        1040: 6,
        1041: 6,
        1042: 6,
        1032: 7,
        2210: 7,
        1210: 15,
        2080: 12,
        2081: 12,
        1250: 12,
        2060: 13,
        2160: 13,
        3070: 14,
        3090: 14,
      }[item.base] ??
      (/dragon|shield|drake|guard/i.test(item.n)
        ? 8
        : /cerulean|magic|moon/i.test(item.n)
          ? 2
          : /crimson|fire|blood/i.test(item.n)
            ? 10
            : /canvas|graven|talisman of/i.test(item.n)
              ? 11
              : /horn/i.test(item.n)
                ? 15
                : 9)
    return `<span class="art charm ${cls}" aria-hidden="true" style="--x:${((n % 4) * 100) / 3}%;--y:${(Math.floor(n / 4) * 100) / 3}%"></span>`
  }
  const n = itemIcon(item)
  return `<span class="art ${cls}" aria-hidden="true" style="--x:${(n % 6) * 20}%;--y:${(Math.floor(n / 6) * 100) / 3}%"></span>`
}
const statIcons = ['heart', 'moon', 'leaf', 'fist', 'feather', 'star', 'faith', 'eye']
const statIcon = (i) => `<span class="statColor a${i}">${icon(statIcons[i], 16)}</span>`
const gearTitle = (i) => esc(i.title)
const goalToken = (g) => [g.key, g.plus, g.aff ?? ''].join(':')
const spot = (i) =>
  i.attached
    ? 'On ' + i.attached + (i.stored ? ' (storage)' : '')
    : i.stored
      ? 'Chest storage'
      : i.slot || 'Carried'
const more = icon('right', 15)
function row(i, sub = '', tail = '', action = 'item', id = i?.idx) {
  return btn(
    action,
    `${art(i)}<span class="rowTitle"><strong>${gearTitle(i)}</strong><span>${sub || esc(i.c)}</span></span>${tail}${more}`,
    'itemRow',
    id,
  )
}
export const pages = [
  ['overview', 'Overview', 'overview'],
  ['inventory', 'Inventory', 'bag'],
  ['optimizer', 'Loadout optimizer', 'blades'],
  ['builds', 'Build library', 'book'],
  ['progress', 'Progression', 'path'],
  ['simulator', 'Simulator', 'sliders'],
  ['history', 'History', 'history'],
  ['settings', 'Settings', 'settings'],
]
export function chrome(s) {
  const a = s.ch,
    ok = !!a && !s.error
  const sidebar = document.querySelector('#sidebar')
  const tab = ([id, text, symbol]) =>
    nav(id, icon(symbol, 19) + text, 'nav ' + (s.page === id ? 'selected' : ''))
  sidebar.innerHTML = `<div class="brand"><span>${mark}</span><div>Gracebound<small>ELDEN RING</small></div></div>
  <div class="navigation"><small>CHARACTER</small>${pages.slice(0, 3).map(tab).join('')}
  <small>PLANNING</small>${pages.slice(3, 7).map(tab).join('')}</div>
  <div class="asideBottom">${tab(pages[7])}
    <div class="saveState"><div><i class="dot ${ok ? '' : 'warning'}"></i><strong>${ok ? 'Tracking save' : 'Waiting for save'}</strong></div>
    <span>${a ? esc(s.save.source) : 'Steam discovery'}</span><span>${a ? s.chars.length + (s.chars.length === 1 ? ' character' : ' characters') + '  ·  Read only' : 'Read only'}</span></div>
  </div>`
  document.querySelector('#top').innerHTML =
    `<h1>${s.page === 'equipped' ? 'Equipment' : pages.find((x) => x[0] === s.page)?.[1]}</h1>
    <div class="tools"><span class="synced">${s.error ? (a ? 'Last good snapshot' : 'Waiting for save') : a ? 'Saved ' + new Date(s.save.saved).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Searching Steam saves'}</span>
    ${btn('help', icon('help', 18), 'iconButton', '', 'Quick start and licenses (F1)')}
    ${btn('refresh', icon('refresh', 17), 'iconButton', '', 'Read save again')}
    ${a ? btn('characters', `${portrait(origin(a).portrait)}<span>${esc(a.name)}</span>${icon('down', 15)}`, 'switcher', '', 'Switch character') : ''}
    </div>`
}
export function noSave(s) {
  return `<section class="welcome"><div class="bigmark">${mark}</div><h2>Find your characters</h2>
    <p>${esc(s.error || 'Looking for your Elden Ring save…')}</p>
    <p>Look for <b>ER0000.sl2</b> inside your Steam ID folder under <b>%APPDATA%\\EldenRing</b>. You can also open a backup.</p>
    <div class="actions">${btn('choose', icon('folder') + ' Choose save', 'gold')}${btn('discover', 'Scan again', 'ghost')}</div><div class="actions">${btn('help', icon('book', 17) + ' Quick start', 'link')}</div></section>`
}
export function picker(s) {
  return `<p class="muted">Each slot has its own goal, filters and history.</p><div class="picker">
    ${s.chars
      .map((c) =>
        btn(
          'character',
          `${portrait(origin(c).portrait)}<div><strong>${esc(c.name)}</strong><span>${origin(c).name} · Lv. ${c.level} · ${fmtTime(c.seconds)}</span></div>
    <span class="slotNo">${c.key === s.ch.key ? icon('check', 17) : '#' + c.slot}</span>`,
          'character ' + (c.key === s.ch.key ? 'picked' : ''),
          c.key,
        ),
      )
      .join('')}</div>`
}
function attributes(a, p) {
  return panel(
    icon('stats') + 'Attributes',
    `<div class="statHead"><span>Attribute</span><span>Current</span><span>Goal</span></div>
  ${attrs.map((name, i) => `<div class="attr"><span>${statIcon(i)}${name}</span>${bar((a.stats[i] / 99) * 100, 'a' + i, (p.target[i] / 99) * 100)}<strong>${a.stats[i]}</strong><span class="goalNum ${p.want[i] ? 'behind' : ''}">${p.target[i]}</span></div>`).join('')}
  <div class="thin"></div><div class="resources">
  ${['HP', 'FP', 'Stamina'].map((n, i) => `<div class="resource"><span>${n}</span>${bar((a.vitals[i * 2] * 100) / a.vitals[i * 2 + 1], 'a' + i)}<span>${fmt(a.vitals[i * 2])} <em>/ ${fmt(a.vitals[i * 2 + 1])}</em></span></div>`).join('')}</div>`,
    nav('simulator', 'Simulate ' + more),
  )
}
const loadSummary = (
  v,
) => `<div class="loadSummary"><div><span>Equip load</span><b>${v.weight.toFixed(1)} <em>/ ${v.limit.toFixed(1)}</em></b><span class="badge ${v.ratio >= 0.7 ? 'orange' : 'green'}">${v.roll}</span></div>
${bar(v.ratio * 100, v.ratio >= 0.7 ? 'a0' : 'goldbar', 70)}</div>`
function equipped(a) {
  const entries = ['R1', 'L1', 'R2', 'L2', 'R3', 'L3', ...armorSlots]
    .map((x) => a.equipped.find((i) => i.slot === x))
    .filter(Boolean)
  const talismans = a.equipped.filter((x) => x.kind === 't').sort((x, y) => x.slot.localeCompare(y.slot))
  return panel(
    icon('shield') + 'Equipment',
    `<div class="equipmentList">${
      entries
        .map((i) =>
          row(
            i,
            (i.kind === 'w' ? (i.slot[0] === 'R' ? 'Right hand ' : 'Left hand ') + i.slot[1] : '') +
              (i.kind === 'a' ? i.c : ''),
            `<em>${i.w != null ? i.w.toFixed(1) : '—'}</em>`,
          ),
        )
        .join('') || empty('No weapons or armor equipped.')
    }</div>
    <div class="talLine"><span>Talismans <em>${talismans.length}/${a.slots}</em></span><div>${talismans.map((t) => btn('item', art(t), 'square', t.idx, t.n)).join('')}${Array.from({ length: a.slots - talismans.length }, () => '<span class="unused">◇</span>').join('')}</div></div>
    ${loadSummary(loadout(a.stats, a.equipped))}`,
    nav('equipped', 'View all ' + more),
    'equipped',
  )
}
const buildPortrait = (b) => portrait(origins[b.origin]?.portrait ?? 9, 'buildFace')
export function dashboard(s) {
  const { ch: a, goal: b } = s,
    p = progress(a, b),
    o = origin(a)
  const next = p.route[0],
    todo = p.gear.find((g) => !g.complete)
  const total = levelCost(a.level)
  const missing = Math.max(0, (next?.cost || total) - a.runes)
  const step = next
    ? `<h3>${attrs[next.attr]} <span>${a.stats[next.attr]} → ${next.to}</span></h3>
    <p>${next.why}</p><div class="pair"><span>${icon('rune', 16)} ${fmt(next.cost)} runes</span><span>${missing ? fmt(missing) + ' short' : 'Affordable'}</span></div>`
    : todo
      ? `<div class="stepGear">${art(todo.item)}<div><small>${todo.have ? 'UPGRADE' : 'FIND'}</small><strong>${gearTitle(todo.item)}</strong></div></div>
    <p>${acquire(s, todo)}</p>`
      : `<h3>Goal reached</h3><p>All tracked attributes and equipment meet this goal.</p>`
  return `<div class="hero">
    <div class="heroBody">${portrait(o.portrait, 'avatar')}<div><small>LEVEL ${a.level} <span>◆</span> ${o.name}</small>
    <h2>${esc(a.name)}</h2>
    <div class="heroFacts"><span>${icon('rune', 18)}<b>${fmt(a.runes)}</b> Runes</span><span>${icon('clock', 16)}${fmtTime(a.seconds)}</span>
    <span>${icon('bag', 16)}${fmt(a.items.length)} entries</span></div></div></div>
    <div class="heroTag">SLOT ${String(a.slot).padStart(2, '0')}</div></div>
    <div class="columns dashboard">
    ${attributes(a, p)}
    ${equipped(a)}
    <div class="stack">
    ${panel(
      icon('flag') + 'Build goal',
      `<div class="goalBox">${ring(p.pct)}<div><h3>${esc(b.name)}</h3><span>${esc(b.focus)}</span></div></div>
    <div class="pair"><span>Attribute targets</span><strong>${p.want.filter((x) => !x).length} / 8</strong></div>
    <div class="pair"><span>Gear milestones</span><strong>${p.done} / ${p.gear.length}</strong></div>
    ${nav('progress', 'View progression ' + icon('arrow', 16), 'gold wide')}`,
      nav('builds', 'Change ' + more),
    )}
    ${panel(icon('path') + (next ? 'Next level' : 'Next step'), step, nav('progress', more, ''), 'step')}
    ${nav('optimizer', icon('blades', 19) + ' Optimize loadout ' + icon('arrow', 17), 'ghost wide tall')}
    </div></div>
    ${mismatched(a) ? callout('The attributes in this save differ from the usual level budget. Recommendations use the saved stats. Rune costs use level ' + a.level + '.') : ''}
    <div class="miniMetrics">${metric('Next level', total ? fmt(total) + ' runes' : 'Level cap', total ? (missing ? fmt(missing) + ' still needed' : 'Ready to level') : '')}
    ${metric('Flask allocation', a.crimson + ' crimson · ' + a.cerulean + ' cerulean')}
    ${metric('Spell memory', a.spells.length + ' memorized', a.memories + ' base slots')}
    ${metric('Blessings', a.blessing + ' / 20', 'Revered Spirit Ash ' + a.spirit + ' / 10')}</div>`
}
function acquire(s, g) {
  if (g.complete)
    return g.have?.attached
      ? 'Applied to ' + esc(g.have.attached) + '.'
      : g.have?.stored
        ? 'In storage. Retrieve it at a Site of Grace.'
        : 'Ready in your inventory.'
  if (g.changeAffinity)
    return (
      'Change the affinity to ' +
      affinities[g.goal.aff] +
      ' at a Site of Grace with a compatible Ash of War.' +
      (g.have.plus < g.goal.plus ? ' Upgrade from +' + g.have.plus + ' to +' + g.goal.plus + '.' : '')
    )
  if (g.have) return `Upgrade from +${g.have.plus} to +${g.goal.plus}. Check the stone list below.`
  return location(s, g.item)
}
function location(s, i) {
  if (s.journal.spoiler) return 'Location hidden by spoiler controls.'
  if (hints[i.key]) return esc(hints[i.key])
  if (i.route?.length) return 'Suggested route · ' + esc(i.route.join(' → '))
  return 'No offline location recorded for this item.'
}
export function titleBar(title, subtitle, extra = '') {
  return `<div class="pageHead"><div><h2>${title}</h2><p>${subtitle}</p></div><div class="actions">${extra}</div></div>`
}
export function inventory(s, only = false) {
  const a = s.ch,
    f = s.filter
  const groups = [...new Set(a.items.map((i) => i.group))].sort()
  const types = groups.map((g) => opt(g, g, f.group)).join('')
  let list = a.items.filter((i) =>
    only
      ? i.slot || (a.tears.includes(i.id) && i.kind === 'g')
      : (!f.group || i.group === f.group) &&
        (f.where === 'all' ||
          (f.where === 'bag' && !i.stored) ||
          (f.where === 'chest' && i.stored) ||
          (f.where === 'equipped' && i.slot)) &&
        (!f.usable || !gaps(i, a.stats).length) &&
        (i.title + ' ' + i.c + ' ' + i.id + ' ' + (i.ash ? label('x' + i.ash) : ''))
          .toLowerCase()
          .includes(f.q.toLowerCase().trim()),
  )
  list.sort((x, y) =>
    f.sort === 'upgrade'
      ? y.plus - x.plus || x.title.localeCompare(y.title)
      : f.sort === 'recent'
        ? y.sequence - x.sequence
        : f.sort === 'weight'
          ? (y.w || 0) - (x.w || 0)
          : f.sort === 'qty'
            ? y.qty - x.qty
            : only || f.sort === 'equipped'
              ? Number(!!y.slot) - Number(!!x.slot) || x.title.localeCompare(y.title)
              : x.title.localeCompare(y.title),
  )
  const per = 60
  f.page = cap(f.page, 0, Math.max(0, Math.ceil(list.length / per) - 1))
  const start = f.page * per
  return `${
    only
      ? titleBar(
          'Equipped items',
          'All occupied gear, ammunition, spells and utility slots.',
          nav('inventory', 'All inventory', 'ghost'),
        )
      : `
    <div class="filters"><label class="search">${icon('search')}<input id="filterQuery" placeholder="Search items, types or IDs" aria-label="Search inventory" value="${esc(f.q)}"></label>
    <select data-filter="group" aria-label="Category"><option value="">All categories</option>${types}</select>
    <select data-filter="where" aria-label="Location">${[
      ['all', 'All locations'],
      ['equipped', 'Equipped'],
      ['bag', 'Carried'],
      ['chest', 'Storage chest'],
    ]
      .map(([id, t]) => opt(id, t, f.where))
      .join('')}</select>
    <select data-filter="sort" aria-label="Sort inventory">${[
      ['equipped', 'Equipped first'],
      ['name', 'Name A–Z'],
      ['recent', 'Newest first'],
      ['upgrade', 'Upgrade level'],
      ['weight', 'Heaviest first'],
      ['qty', 'Quantity'],
    ]
      .map(([id, t]) => opt(id, t, f.sort))
      .join('')}</select>
    <label class="checkbox"><input type="checkbox" data-filter="usable" ${f.usable ? 'checked' : ''}>Requirements met</label>
    ${btn('resetFilters', 'Reset', 'link')}</div>`
  }
    <div class="results"><span>${fmt(list.length)} matching entries · ${fmt(a.items.filter((x) => x.stored).length)} in storage</span>
    ${list.length > per ? `<span>${f.page > 0 ? btn('page', 'Previous', 'link', -1) : ''} ${f.page + 1} of ${Math.ceil(list.length / per)} ${start + per < list.length ? btn('page', 'Next', 'link', 1) : ''}</span>` : ''}</div>
    <section class="panel invTable">
    <div class="invRow labels"><span>Item</span><span>Type</span><span>Location</span><span>Weight</span><span>Qty</span><span></span></div>
    ${
      list
        .slice(start, start + per)
        .map((i) => {
          const warn = gaps(i, a.stats).length
          return btn(
            'item',
            `<span>${art(i)}<span class="rowTitle"><strong>${gearTitle(i)}</strong>
        ${warn ? '<span class="orange">Check requirements</span>' : i.ash ? '<span>' + esc(label('x' + i.ash)) + '</span>' : ''}</span></span>
        <span>${esc(i.c)}</span><span class="${i.slot ? 'goldText' : ''}">${esc(spot(i))}</span><span>${i.w != null ? i.w.toFixed(1) : '—'}</span><strong>${fmt(i.qty)}</strong>${more}`,
            'invRow',
            i.idx,
          )
        })
        .join('') || empty('No matching entries. Try another filter.')
    }
    </section>`
}

function reqLine(i, stats, two) {
  const req = requirements(i, stats, two)
  return req.length
    ? `<div class="reqs">${req.map((r) => `<span class="badge ${r.missing ? 'orange' : 'green'}">${attrKeys[r.index].toUpperCase()} ${r.need}${r.missing ? ' · +' + r.missing + ' needed' : ''}</span>`).join('')}</div>`
    : ''
}
function offense(w) {
  if (!w) return ''
  return `<div class="attackLine">${metric('Attack rating', w.ar)}${w.cast ? metric('Spell scaling', w.cast) : ''}
    ${[...w.damage, ...w.status].map(([n, amount]) => metric(n, amount)).join('')}</div>`
}
export function details(s, i) {
  const a = s.ch,
    w = attack(i, a.stats, false),
    two = attack(i, a.stats, true),
    at = a.items.filter((x) => x.key === i.key)
  const cur = a.active && attack(a.active, a.stats)
  const guide = i.kind === 'w' ? stoneFor(i.m, i.plus + 1) : null
  const summary = w
    ? `<h4>One-handed requirements</h4>${reqLine(i, a.stats, false) || 'None'}
    ${!w.valid && two.valid ? callout('You meet the requirements with two hands.') : ''}
    ${offense(w)}
    <div class="pair"><span>Two-handed AR</span><strong>${two.ar}${two.valid ? '' : ' · requirements unmet'}</strong></div>
    ${cur && w.valid && cur.valid && !isShield(i) && i.idx !== a.active.idx ? `<div class="pair"><span>One-handed vs. ${gearTitle(a.active)}</span><strong>${w.ar - cur.ar >= 0 ? '+' : ''}${w.ar - cur.ar} AR</strong></div>` : ''}
    <div class="pair"><span>Scaling</span><strong>${
      Object.entries(w.scaling)
        .map(([name, v]) => name.toUpperCase() + ' ' + (DB.scalingTiers.find(([m]) => v >= m)?.[1] || '—'))
        .join(' · ') || 'None'
    }</strong></div>
    ${i.guard ? `<div class="pair"><span>Base physical block · guard boost</span><strong>${i.guard[0]}% · ${i.guard[1]}</strong></div>` : ''}
    ${i.ash ? `<div class="pair"><span>Ash of War</span><strong>${esc(label('x' + i.ash))}</strong></div>` : ''}
    ${guide ? `<div class="pair"><span>Next upgrade · +${i.plus + 1}</span><strong>${guide.qty} × ${esc(label(guide.key))}</strong></div>` : ''}
    <p>AR estimates use your saved attributes and weapon upgrade. Actual damage depends on attacks, defenses and buffs.</p>`
    : ''
  return `<div class="intro">${art(i, 'big')}<div><small>${esc(i.c)} ${i.w != null ? '· ' + i.w.toFixed(1) + ' wt' : ''}</small><h3>${gearTitle(i)}</h3><span>${i.idx != null ? esc(spot(i)) + ' · ' : ''}${fmt(sum(at.map((j) => j.qty)))} owned · ID ${i.id ?? i.base}</span></div></div>
    ${summary}
    ${i.kind === 't' && effects[i.base] ? '<h4>Talisman effect</h4><p>' + esc(effects[i.base]) + '</p>' : ''}
    ${i.kind === 't' && i.family && a.equipped.some((x) => x.key !== i.key && x.family === i.family) ? callout('Shares a slot restriction with ' + gearTitle(a.equipped.find((x) => x.key !== i.key && x.family === i.family)) + '. Replace it to equip this talisman.') : ''}
    ${i.defense ? `<h4>Damage negation · ${i.p} poise</h4><div class="itemNumbers">${['Physical', 'Strike', 'Slash', 'Pierce', 'Magic', 'Fire', 'Lightning', 'Holy'].map((x, k) => metric(x, i.defense[k] + '%')).join('')}</div>` : ''}
    ${spellTypes.includes(i.c) ? `<h4>${i.slots} memory · ${i.fp} FP</h4>${reqLine(i, a.stats)}` : ''}
    <h4>Acquisition</h4><p>${location(s, i)}</p>
    <div class="actions">${i.variant && !isShield(i) && i.idx != null && i.type !== 87 ? btn('pin', 'Build around this', 'gold', i.idx) : ''}
    ${i.variant ? btn('simulateItem', 'Simulate', 'ghost', i.key + ':' + i.plus + ':' + i.aff) : ''}
    ${DB.items[i.key] ? btn('addGoal', icon('plus', 16) + ' Add to goal', 'ghost', i.key + ':' + i.plus + ':' + i.aff) : ''}</div>`
}
export function library(s) {
  const list = s.builds.filter(
    (b) =>
      (!s.buildTag || b.tag === s.buildTag) &&
      (
        b.name +
        ' ' +
        b.focus +
        ' ' +
        (origins[b.origin]?.name || '') +
        ' ' +
        b.gear.map((g) => label(g.key)).join(' ')
      )
        .toLowerCase()
        .includes(s.query.trim().toLowerCase()),
  )
  list.sort(
    (a, b) =>
      Number(b.id === s.goal.id) - Number(a.id === s.goal.id) ||
      Number(b.origin === s.ch.origin) - Number(a.origin === s.ch.origin),
  )
  return `${titleBar(
    'Choose a goal',
    'Track one goal per character. Switching preserves your custom builds.',
    btn('edit', icon('plus', 16) + ' New build', 'gold', 'new'),
  )}
    <div class="filters"><label class="search">${icon('search')}<input id="buildQuery" placeholder="Build, class or gear" value="${esc(s.query)}" aria-label="Search builds"></label>
    <div class="segments">${['', 'Class', 'Specialist', 'Shadow', 'Custom'].map((t) => btn('buildTag', t || 'All', s.buildTag === t ? 'chosen' : '', t)).join('')}</div></div>
    <div class="library">${
      list
        .map((b) => {
          const p = progress(s.ch, b),
            current = b.id === s.goal.id
          return `<section class="panel buildCard ${current ? 'tracking' : ''}">
        <div class="intro">${buildPortrait(b)}<div><small>${current ? 'TRACKING' : b.tag === 'Custom' ? 'CUSTOM' : origins[b.origin]?.name + ' · ' + b.tag}</small><h3>${esc(b.name)}</h3><span>${esc(b.focus)}</span></div></div>
        <p>${esc(b.summary)}</p>
        <div class="pair"><span>${p.done}/${p.gear.length} gear · ${p.left} levels left</span><strong>${p.pct}%</strong></div>${bar(p.pct, 'goldbar')}
        <div class="actions">${btn('preview', 'Details', 'link', b.id)}${btn('edit', b.tag === 'Custom' ? 'Edit' : 'Customize', 'link', b.id)}
          ${current ? nav('progress', 'Progress ' + more, 'ghost') : btn('track', 'Track goal', 'ghost', b.id)}</div>
      </section>`
        })
        .join('') || empty('No matching builds. Create a custom goal or change the filters.')
    }</div>`
}
export function preview(s, b) {
  const p = progress(s.ch, b)
  return `<div class="intro">${buildPortrait(b)}<div><small>${esc(b.focus)}</small><h3>${esc(b.name)}</h3><span>${p.pct}% complete · ${p.left} levels left</span></div></div>
    <p>${esc(b.summary)}</p><div class="itemNumbers">${attrs.map((n, i) => metric(attrKeys[i].toUpperCase(), p.target[i])).join('')}</div>
    <div class="list">${p.gear.map((g) => row(g.item, g.complete ? 'Complete' : g.changeAffinity ? 'Change affinity' : g.have ? 'Upgrade needed' : 'Missing', g.complete ? icon('check') : '', 'catalog', goalToken(g.goal))).join('')}</div>
    <div class="actions">${btn('track', 'Track goal', 'gold', b.id)}${btn('edit', b.tag === 'Custom' ? 'Edit' : 'Customize', 'ghost', b.id)}
    ${b.tag === 'Custom' ? btn('delete', 'Delete', 'link danger', b.id) : ''}</div>`
}
const statsInput = (values, floor) =>
  `<div class="statInputs">${attrs
    .map(
      (name, i) => `<label>${statIcon(i)}${name}
  <input type="number" data-stat="${i}" min="${floor[i]}" max="99" value="${values[i]}" required></label>`,
    )
    .join('')}</div>`
export function affinityOptions(i, val, any = true) {
  return (
    (any ? opt('', 'Any affinity', val ?? '') : '') +
    affinities.map((n, k) => (DB.variants[i.base + 100 * k] ? opt(k, n, val) : '')).join('')
  )
}
export function editor(s) {
  const b = s.draft
  return `<form id="editor"><div class="fields">
    <label>Build name<input maxlength="50" required id="draftName" value="${esc(b.name)}" placeholder="Name your build"></label>
    <label>Playstyle<select id="draftStyle">${Object.entries(styles)
      .map(([k, v]) => opt(k, v, b.style))
      .join('')}</select></label>
  </div><h4>Minimum attributes</h4>${statsInput(b.stats, origin(s.ch).stats)}
  <p id="draftCost"></p><div id="draftWarnings"></div>
  <label>Notes<input id="draftNotes" maxlength="300" value="${esc(b.summary)}" placeholder="How you want to play"></label>
  <h4>Gear checklist</h4><div id="draftGear"></div>
  <label class="search">${icon('search')}<input type="search" id="draftSearch" placeholder="Find equipment, spells, materials or ashes" aria-label="Find a catalog item"></label>
  <div id="draftResults" class="resultsList"></div>
  <div class="actions sticky">${btn('saveDraft', icon('save') + ' Save & track', 'gold')}${btn('close', 'Cancel', 'ghost')}</div></form>`
}
export const styles = {
  balanced: 'Balanced',
  heavy: 'Strength',
  fast: 'Dexterity',
  bleed: 'Bleed',
  guard: 'Shield',
  sorcery: 'Sorcery',
  faith: 'Faith',
  paladin: 'Strength / Faith',
  hybrid: 'Spellblade',
  dragon: 'Dragon Communion',
}
export function draftGear(s) {
  return (
    s.draft.gear
      .map((g, k) => {
        const i = makeItem(g.key, g.plus, g.aff || 0)
        return `<div class="draftItem">${art(i)}<strong>${esc(i.n)}</strong>
    ${i.variant && DB.variants[i.base + 100] ? `<select aria-label="Affinity" data-aff="${k}">${affinityOptions(i, g.aff)}</select>` : ''}
    ${
      i.m
        ? `<select aria-label="Upgrade target" data-plus="${k}">${options(
            Array.from({ length: i.m + 1 }, (_, n) => '+' + n),
            g.plus,
          )}</select>`
        : ''
    }
    ${k ? btn('up', '↑', 'iconButton', k, 'Move up') : ''}${btn('remove', icon('close', 16), 'iconButton', k, 'Remove item')}</div>`
      })
      .join('') || '<p>No gear targets yet. You can also save a stats-only build.</p>'
  )
}
export function draftResults(s, q) {
  if (!q.trim()) return ''
  const results = Object.entries(DB.items)
    .filter(
      ([k, v]) =>
        !s.draft.gear.some((g) => g.key === k) &&
        (v.n + ' ' + v.c + ' ' + k).toLowerCase().includes(q.toLowerCase().trim()),
    )
    .sort(
      ([k, a], [l, b]) =>
        Number(b.n.toLowerCase() === q.toLowerCase()) - Number(a.n.toLowerCase() === q.toLowerCase()),
    )
    .slice(0, 50)
  return (
    results
      .map(([k, v]) =>
        btn(
          'include',
          art(makeItem(k)) +
            '<strong>' +
            esc(v.n) +
            '</strong><span>' +
            esc(v.c) +
            '</span>' +
            icon('plus', 15),
          'resultItem',
          k,
        ),
      )
      .join('') || '<p>No more matches.</p>'
  )
}
function stoneGuide(key) {
  if (key === 'g10140' || key === 'g10168')
    return 'Final stones are finite. Reserve one for a weapon you intend to keep.'
  const id = +key.slice(1)
  if (id <= 10107)
    return (
      ['Raya Lucaria Crystal Tunnel', 'Sealed Tunnel', 'Zamor Ruins', 'Crumbling Farum Azula'][
        Math.floor((id - 10100) / 2)
      ] + ' · Smithing-Stone Miner’s Bell Bearing'
    )
  return (
    [
      'Sellia Crystal Tunnel',
      'Altus Tunnel',
      'First Church of Marika',
      'Tempest-Facing Balcony',
      'Beside the Great Bridge route',
    ][id === 10200 ? 4 : Math.floor((id - 10160) / 2)] + ' · Somberstone Miner’s Bell Bearing'
  )
}
export function route(s) {
  const { ch: a, goal: b } = s,
    p = progress(a, b),
    upgrade = stones(a, p.gear)
  const safe = s.journal.spoiler,
    ready = p.route.filter((x) => x.total <= a.runes).length
  return `${titleBar(esc(b.name), esc(b.summary), btn('edit', icon('edit', 15) + ' Customize', 'ghost', b.id) + nav('builds', 'Change goal', 'gold'))}
    <div class="miniMetrics">${metric('Goal', p.pct + '%', p.done + ' of ' + p.gear.length + ' gear milestones')}
      ${metric('Projected level', fmt(p.projected), p.left + ' more levels')}
      ${metric('Leveling cost', fmt(p.cost), fmt(Math.max(0, p.cost - a.runes)) + ' runes short')}
      ${metric('Affordable now', ready + ' levels', fmt(a.runes) + ' runes held')}</div>
    ${mismatched(a) ? callout('Saved level and attributes do not match the standard point budget. This is a forward projection from your saved level.') : ''}
    <div class="columns double">
      <div class="stack">
      ${panel(
        icon('level') + 'Leveling plan',
        `<p>Each target is a minimum. Existing points stay in place.</p>
        <div class="compactAttrs">${attrs.map((n, i) => `<div>${statIcon(i)}${n}<span>${a.stats[i]} <em>/</em> ${p.target[i]}</span>${p.want[i] ? '<strong>+' + p.want[i] + '</strong>' : icon('check', 16)}</div>`).join('')}</div>
        ${
          p.route.length
            ? `<div class="planHead"><small>LEVEL</small><small>INVEST IN</small><small>RUNES</small></div>
        ${p.route
          .slice(0, s.expanded ? undefined : 7)
          .map(
            (r) =>
              `<div class="levelRow"><span class="${r.total <= a.runes ? 'greenText' : ''}">${r.level}</span><div><strong>${attrs[r.attr]} → ${r.to}</strong><span>${esc(r.why)}</span></div><span>${fmt(r.cost)}</span></div>`,
          )
          .join('')}
        ${p.route.length > 7 ? btn('expand', s.expanded ? 'Show less' : 'Show all ' + p.route.length + ' levels', 'ghost wide') : ''}`
            : callout('All attribute targets met. Focus on any outstanding equipment milestones.')
        }`,
      )}
        ${panel(icon('info') + 'How progress works', '<p>Attribute investment from your class baseline is worth 65%. Completing the ordered item targets, including chosen upgrades and affinities, is worth 35%. A goal with only one part gives it full weight. Rune totals cover leveling only.</p>')}
      </div>
      <div class="stack">
        ${panel(
          icon('flag') + 'Gear roadmap',
          `<label class="checkbox"><input id="spoilers" type="checkbox" ${safe ? 'checked' : ''}> Hide acquisition spoilers</label>
          <div class="roadmap">${
            p.gear
              .map(
                (
                  g,
                  k,
                ) => `<div class="step ${g.complete ? 'finished' : ''}"><b>${g.complete ? icon('check', 14) : k + 1}</b><div>
          ${btn('catalog', gearTitle(g.item), 'link', goalToken(g.goal))}
          <p>${acquire(s, g)}</p>${g.need.length ? reqLine(g.item, a.stats) : ''}
          </div></div>`,
              )
              .join('') || empty('No items in this goal.')
          }</div>`,
          `<em>${p.done} / ${p.gear.length}</em>`,
        )}
        ${panel(
          icon('star') + 'Upgrade materials',
          upgrade.list.length
            ? `<p>Based on your best matching copy and stones in both bags. Expand a weapon for each step. Shortages include earlier upgrades in this list.</p>
          ${upgrade.plan
            .map(
              ({
                item,
                plus,
                steps,
              }) => `<details class="steps"><summary>${esc(item.n)} <strong>+${plus} → +${item.plus}</strong></summary>
          ${steps.map((r) => `<div class="pair"><strong>+${r.next}</strong><span>${r.qty} × ${esc(label(r.key))}</span><span class="${r.short ? 'goldText' : 'greenText'}">${r.short ? r.short + ' short' : 'In stock'}</span></div>`).join('')}</details>`,
            )
            .join('')}
          <div class="thin"></div>${upgrade.list
            .map(
              (
                x,
              ) => `<div class="material"><div class="pair"><span>${esc(label(x.key))}</span><strong class="${x.have >= x.qty ? 'greenText' : 'goldText'}">${x.have} / ${x.qty}</strong></div>
          ${!safe && x.have < x.qty ? '<p>' + stoneGuide(x.key) + '</p>' : ''}</div>`,
            )
            .join('')}
          ${safe ? '' : '<p>Give bearings to the Twin Maiden Husks to unlock purchases.</p>'}`
            : '<p>No further smithing stones required for this goal.</p>',
        )}
      </div>
    </div>`
}

export const explanations = [
  'Ranks by unbuffed attack rating. For a dedicated spellcasting goal, spell scaling also contributes. Attack rating does not measure speed or enemy defenses.',
  'Favors armor negation, shields, HP and staying power, then attack and stance pressure.',
  'Balances your class and build goals with attack, status buildup, protection and mobility.',
  'Weights reach, speed by weapon family, poise and status pressure. This is a matchup-independent estimate.',
]
export function optimizer(s) {
  const a = s.ch,
    o = s.prefs
  const choices = a.items
    .filter((i) => i.variant && !isShield(i) && i.type !== 87 && (o.stored || !i.stored))
    .sort((a, b) => a.n.localeCompare(b.n))
  if (!choices.some((i) => i.idx === s.pin)) s.pin = null
  const list = optimize(a, s.goal, { ...o, pin: s.pin })
  const top = list[0],
    current = loadout(a.stats, a.equipped)
  const shell = `<div class="modes">${modes.map((m, i) => btn('mode', icon(['bolt', 'shield', 'scales', 'blades'][i]) + m, o.mode === i ? 'chosen' : '', i)).join('')}</div>
    <div class="filters">
    <label>Weapon<select id="pin" class="choice">${opt('', 'Best available', s.pin)}${choices.map((i) => opt(i.idx, i.title + (i.stored ? ' · Storage' : ''), s.pin)).join('')}</select></label>
    <label>Handling<select data-pref="hand">${[
      ['auto', 'Either'],
      ['one', 'One-handed'],
      ['two', 'Two-handed'],
    ]
      .map(([v, n]) => opt(v, n, o.hand))
      .join('')}</select></label>
    <label>Maximum load<select data-pref="roll">${['Light', 'Medium', 'Heavy'].map((n) => opt(n, n, o.roll)).join('')}</select></label>
    <label class="checkbox"><input type="checkbox" data-pref="stored" ${o.stored ? 'checked' : ''}> Include storage</label>
    ${btn('resetOptimizer', 'Reset', 'link')}</div>`
  if (!top) {
    const i = a.items[s.pin]
    return (
      shell +
      empty(
        'No eligible weapon fits these settings. Check your roll limit, handling and ammunition.' +
          (i ? reqLine(i, a.stats, o.hand === 'two') : ''),
      )
    )
  }
  const equipment = top.gear
    .map((i) => {
      const reason =
        top.picks.find((x) => x.i.idx === i.idx)?.reason ||
        (i === top.main
          ? top.two
            ? 'Two-handed'
            : 'Main hand'
          : i === top.off
            ? 'Off hand'
            : i.c + ' · ' + i.p + ' poise')
      return row(
        i,
        esc(reason),
        `<span class="status ${i.slot ? 'greenText' : ''}">${i.stored ? 'Retrieve' : i.slot ? 'Equipped' : 'Equip'}</span>`,
      )
    })
    .join('')
  const active = attack(a.active, current.stats, a.hands[0] === 2)
  const diff = active ? top.weapon.ar - active.ar : 0
  const compare = (n, t, b) => metric(n, t, 'Current ' + b)
  const occupied = new Set(top.gear.map((g) => g.idx))
  const remove = a.equipped.filter((i) => !occupied.has(i.idx))
  return (
    shell +
    `<div class="columns double optimizer">
    <div class="stack">
    ${panel(
      icon('blades') + 'Recommended kit',
      `<div class="intro">${art(top.main, 'big')}<div><small>${top.two ? 'TWO-HANDED' : 'ONE-HANDED'} · ${esc(top.main.c)}</small><h3>${gearTitle(top.main)}</h3>
    <span>${top.off ? 'With ' + gearTitle(top.off) : top.shot ? 'With ' + gearTitle(top.shot) : 'No off-hand item'}</span></div></div>
    <div class="itemNumbers">
    ${metric('Weapon AR', top.weapon.ar, active ? (diff >= 0 ? '+' : '') + diff + ' vs. current' : 'Unbuffed')}
    ${compare('Poise', top.wear.poise, current.poise)}
    ${compare('Armor phys.', top.wear.defense[0] + '%', current.defense[0] + '%')}
    ${top.weapon.cast ? metric('Scaling', top.weapon.cast) : metric('Load', Math.round(top.wear.ratio * 100) + '%', top.wear.roll)}
    </div>${loadSummary(top.wear)}
    <p>${explanations[o.mode]}</p>
    ${top.weapon.status.length ? '<p>' + top.weapon.status.map(([x, y]) => x + ' ' + y).join(' · ') + '</p>' : ''}
    ${btn('simulateKit', icon('sliders', 16) + ' Try in simulator', 'gold wide')}`,
      `<span class="badge green">${modes[o.mode]}</span>`,
    )}
    ${panel(
      icon('stats') + 'Alternatives',
      `<p>Choose a weapon to see the rest of its kit.</p>
      ${
        list
          .slice(1, 7)
          .map((v, k) =>
            row(
              v.main,
              (v.two ? 'Two hands' : 'One hand') + ' · ' + v.wear.roll + ' load',
              `<strong>${v.weapon.ar} AR</strong>`,
              'pin',
              v.main.idx,
            ),
          )
          .join('') ||
        (s.pin != null
          ? btn('unpin', 'Compare all eligible weapons', 'link')
          : empty('No other eligible weapons.'))
      }`,
      `<em>${list.length} ranked</em>`,
    )}
      ${callout('Owned items only. Requirements use base stats. Scores consider reinforcement, affinity and common talismans. Armor negation excludes temporary buffs and special effects. Gear changes happen in game.')}
    </div>
    <div class="stack">
    ${panel(
      icon('shield') + 'What to equip',
      equipment +
        (top.shot ? row(top.shot, 'Ammunition · ' + spot(top.shot)) : '') +
        top.spells.map((i) => row(i, 'Memorize · ' + i.fp + ' FP')).join('') +
        (remove.length
          ? `<h4>Free these slots</h4><p>${remove.map((i) => esc(i.slot) + ' · ' + gearTitle(i)).join('<br>')}</p>`
          : ''),
      `<em>${top.picks.length} / ${a.slots} talismans</em>`,
    )}
    </div></div>`
  )
}
export function simState(a, gear = a.equipped) {
  const order = (side, active) =>
    [active, ...[0, 1, 2].filter((v) => v !== active)].map((n) => gear.find((i) => i.slot === side + (n + 1)))
  const [main, r2, r3] = order('R', a.hands[2])
  const [off, l2, l3] = order('L', a.hands[1])
  const items = [
    main,
    off,
    ...armorSlots.map((n) => gear.find((i) => i.c === n)),
    ...Array.from({ length: a.slots }, (_, j) => gear.find((i) => i.slot === 'Talisman ' + (j + 1))),
    r2,
    l2,
    r3,
    l3,
  ]
  return {
    stats: [...a.stats],
    items: items.map((i) => (i ? { key: i.key, plus: i.plus, aff: i.aff } : null)),
    two: a.hands[0] === 2,
  }
}
const simulationItem = (x) => x && makeItem(x.key, x.plus, x.aff)
export function simulator(s) {
  const a = s.ch,
    q = s.sim
  const labels = [
    'Main hand',
    'Off hand',
    ...armorSlots,
    ...Array.from({ length: a.slots }, (_, i) => 'Talisman ' + (i + 1)),
    'Reserve R',
    'Reserve L',
    'Reserve R',
    'Reserve L',
  ]
  const owned = new Set(a.items.map((i) => i.key))
  const gear = Object.entries(DB.items)
    .filter(([k, i]) => i.type || 'at'.includes(k[0]))
    .sort(([k, x], [l, y]) => x.n.localeCompare(y.n))
  return `${titleBar(
    'Build simulator',
    'Try other stats, weapons and armor. Only this preview changes.',
    btn('simBase', 'Use equipped', 'ghost') +
      btn('simGoal', 'Use goal', 'ghost') +
      btn('simDraft', 'Save as goal', 'gold'),
  )}
    ${q.note ? callout(esc(q.note)) : ''}
    <div class="columns double">
    <div class="stack">
    ${panel(icon('stats') + 'Attributes', statsInput(q.stats, origin(a).stats))}
    ${panel(
      icon('shield') + 'Preview equipment',
      `<div class="simGear">${labels
        .map((n, index) => {
          const x = q.items[index],
            i = simulationItem(x)
          const options = gear.filter(([k, v]) =>
            index < 2 || index >= 6 + a.slots ? !!v.type : index < 6 ? v.c === n : k[0] === 't',
          )
          return `<div class="simSlot"><label>${n}</label><select aria-label="${n}" data-gear="${index}">${opt('', 'Empty', x?.key)}${options.map(([k, v]) => opt(k, (owned.has(k) ? '✓ ' : '') + v.n, x?.key)).join('')}</select>
       ${i?.m ? `<select data-upgrade="${index}" aria-label="${n} upgrade">${Array.from({ length: i.m + 1 }, (_, n) => opt(n, '+' + n, i.plus)).join('')}</select>` : ''}
       ${i?.variant && DB.variants[i.base + 100] ? `<select class="simAff" data-infusion="${index}" aria-label="${n} affinity">${affinityOptions(i, i.aff, false)}</select>` : ''}</div>`
        })
        .join(
          '',
        )}</div><p>✓ marks owned base items. All six weapon slots add weight. The main and off hands represent the selected pair.</p>`,
    )}
     </div>
     <div class="stack"><section class="panel simResult"><div class="sectionTitle"><h2>${icon('sliders')}Projected stats</h2><label class="checkbox"><input type="checkbox" id="two" ${q.two ? 'checked' : ''}>Two hands</label></div><div id="simValues">${simValues(s)}</div></section></div>
     </div>`
}
export function simValues(s) {
  const q = s.sim,
    a = s.ch
  const items = q.items.map(simulationItem),
    gear = items.filter(Boolean),
    values = loadout(q.stats, gear)
  const w = attack(items[0], values.stats, q.two)
  const off = attack(items[1], values.stats, false)
  const extra = sum(q.stats.map((n, i) => Math.max(0, n - a.stats[i])))
  const respec = q.stats.some((v, i) => v < a.stats[i])
  const from = loadout(a.stats, a.equipped)
  const tal = gear.filter((i) => i.kind === 't').map((i) => i.family)
  const before = attack(a.active, from.stats, a.hands[0] === 2)
  const compare = (n, k) => metric(n, fmt(values[k]), 'Now ' + fmt(from[k]))
  return `<div class="miniMetrics">${metric('Stat budget', 'Lv. ' + (sum(q.stats) - 79), 'Standard allocation')}${metric('Levels to add', extra, 'Without respec')}</div>
    ${respec ? callout('Some stats are below current values. Reallocating points requires rebirth.') : ''}
    ${new Set(tal).size < tal.length ? callout('Two talismans conflict. Choose different families before relying on these totals.', 'warn') : ''}
    ${values.unknown ? callout('At least one item has no weight data. Load is incomplete.', 'warn') : ''}
    ${
      items[0]
        ? `<div class="intro">${art(items[0], 'big')}<div><small>MAIN HAND</small><h3>${gearTitle(items[0])}</h3><span>${before ? 'Current weapon · ' + before.ar + ' AR' : ''}</span></div></div>
     ${reqLine(items[0], values.stats, q.two)}${offense(w)}`
        : '<p>No main weapon selected.</p>'
    }
    ${off ? `<div class="pair"><span>Off hand · ${gearTitle(items[1])}</span><strong>${off.cast ? off.cast + ' scaling' : off.ar + ' AR'}</strong></div>` : ''}
    ${items[1] && gaps(items[1], values.stats).length ? callout('Off-hand requirements unmet. ' + reqLine(items[1], values.stats)) : ''}
    ${mismatched(a) ? callout('Level ' + a.level + ' in the save. The standard budget is based on attribute totals and can differ from the recorded level.') : ''}
    <div class="itemNumbers">${compare('HP', 'hp')}${compare('FP', 'fp')}${compare('Stamina', 'stamina')}${compare('Poise', 'poise')}</div>
    ${loadSummary(values)}
    <h4>Armor damage negation</h4><div class="itemNumbers">${['Physical', 'Strike', 'Slash', 'Pierce', 'Magic', 'Fire', 'Lightning', 'Holy'].map((n, k) => metric(n, values.defense[k] + '%')).join('')}</div>
    <p>Estimates include armor, common stat talismans and two-handed Strength. Buffs, Great Runes, conditional effects, armor bonuses and enemy defenses are excluded.</p>`
}
function historicalItem(id) {
  const kind = id[0],
    value = +id.slice(1)
  return makeItem(
    keyFor(kind, value),
    kind === 'w' ? value % 100 : 0,
    kind === 'w' ? Math.floor(value / 100) % 100 : 0,
  ).title
}
export function history(s) {
  const entries = s.journal.history[s.ch.key]?.entries || []
  const levels = entries.slice().reverse()
  const first = levels[0],
    last = levels.at(-1)
  if (!last) return empty('Waiting for a snapshot.')
  const date = (t) => new Date(t).toLocaleString()
  const min = Math.min(...levels.map((e) => e.level)),
    max = Math.max(...levels.map((e) => e.level))
  const chart = levels.map((e, i) => [
    (i * 980) / (levels.length - 1),
    112 - ((e.level - min) * 98) / Math.max(1, max - min),
  ])
  return `${titleBar('Character journal', 'Snapshots are recorded on level, gear or inventory changes and every 15 minutes of saved play.')}
    <div class="miniMetrics">${metric('Snapshots', entries.length, 'Latest 180 kept')}${metric('Levels gained', last.level - first.level, 'Since tracking began')}${metric('Playtime tracked', fmtTime(Math.max(0, last.seconds - first.seconds)))}${metric('Held runes', fmt(last.runes))}</div>
    ${levels.length > 1 ? `<div class="panel chart"><div class="pair">Level ${first.level}<strong>Level ${last.level}</strong></div><svg viewBox="-3 0 986 129" preserveAspectRatio="none"><path d="M${chart.map((x) => x.join(' ')).join(' L')}" fill="none" stroke="#d3b675" stroke-width="2.5"/></svg></div>` : ''}
    ${entries
      .map((e, i) => {
        const prev = entries[i + 1],
          change = prev
            ? e.stats
                .map((x, j) =>
                  x - prev.stats[j]
                    ? attrKeys[j].toUpperCase() + ' ' + (x > prev.stats[j] ? '+' : '') + (x - prev.stats[j])
                    : '',
                )
                .filter(Boolean)
            : []
        return `<details class="panel journal" ${i === 0 ? 'open' : ''}><summary><strong>Lv. ${e.level}</strong> ${date(e.when)} <em>${fmtTime(e.seconds)} · ${fmt(e.items)} entries</em></summary>
      <p>${change.length ? change.join(' · ') : prev ? 'No attribute changes' : 'First recorded allocation'} · ${fmt(e.runes)} runes</p>
      <div class="tags">${e.stats.map((n, i) => '<span>' + attrKeys[i].toUpperCase() + ' ' + n + '</span>').join('')}</div>
      <h4>Equipped</h4><p>${e.gear.map((x) => esc(historicalItem(x.split('|')[1]))).join(' · ') || 'No recorded gear'}</p>
      ${e.diff.length ? `<h4>Inventory changes</h4><p>${e.diff.map(([id, n]) => esc(historicalItem(id)) + ' ' + (n > 0 ? '+' : '') + n).join(' · ')}</p>` : ''}</details>`
      })
      .join('')}`
}
export function settings(s) {
  return `<div class="columns double"><div class="stack">
    ${panel(
      icon('folder') + 'Save source',
      `<h3>${esc(s.info.filename || 'Automatic discovery')}</h3>
      <p>${s.info.manual ? 'Tracking a manually selected file. Copies outside the Steam save location have separate goals and history.' : 'Tracking the most recently written Steam save under %AppData%\\EldenRing.'} Checks every three seconds while this window is open.</p>
      <div class="actions">${btn('choose', 'Choose file', 'ghost')}${btn('discover', 'Use Steam save', 'link')}</div>
      ${s.save ? `<div class="thin"></div><div class="pair"><span>Save format</span><strong>v${s.save.version}</strong></div><div class="pair"><span>Characters</span><strong>${s.chars.length}</strong></div>` : ''}`,
    )}
    ${panel(
      icon('shield') + 'Local backups',
      `<label class="checkbox"><input id="autoBackup" type="checkbox" ${s.info.automatic ? 'checked' : ''}> Back up Steam saves automatically</label>
      <p>On a new, validated Steam save, keep at most one copy per 30 minutes and retain the newest five automatic backups. Manually selected files are excluded. Manual backups are always kept.</p>
      <div class="actions">${btn('backup', 'Back up now', 'gold')}${btn('folder', 'Open backups ' + more, 'link')}</div><p>${s.info.copies || 0} backups in the app folder</p>`,
    )}
    </div><div class="stack">
    ${panel(icon('eye') + 'Spoiler controls', `<label class="checkbox"><input id="spoilers" type="checkbox" ${s.journal.spoiler ? 'checked' : ''}> Hide acquisition spoilers</label><p>Hides location, encounter and quest hints. Item and build names stay visible so you can plan.</p>`)}
    ${panel(
      icon('info') + 'About Gracebound',
      `<p>Unofficial Elden Ring companion · ${esc(s.version || '1.0.1')}</p>
      <div class="actions">${btn('help', 'Quick start', 'ghost')}${btn('notices', 'Credits & licenses', 'link')}</div>
      <p>The app reads your save without writing to it. It does not need the game installation or access to the running game. Your journal, build goals and backups stay on this PC.</p>
      <p class="wrap">${esc(s.info.folder || '%LocalAppData%\\Gracebound')}</p>
      <p>Weapon data uses regulation 1.17. Most armor and spell tables use 1.16. Shadow of the Erdtree is included. Unidentified items remain visible and are excluded from scoring. Illustrations represent classes and item types.</p>
      <p>To share Gracebound, send the standalone executable. Your personal saves and preferences stay on this computer.</p>`,
    )}
    </div></div>`
}
