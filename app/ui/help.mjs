import {btn,esc} from './views.mjs'
import {icon} from './icons.mjs'

const notices = [
  ['Weapon data · Tom Clark', 'weapon-data-license.txt'],
  ['Route data · er-guide contributors', 'guide-license.txt'],
  ['Cinzel typeface', 'Cinzel-OFL.txt'],
  ['WebView2 license', 'webview2-license.txt'],
  ['WebView2 notices', 'webview2-notice.txt'],
  ['.NET license', 'dotnet-license.txt'],
  ['Windows Desktop license', 'desktop-license.txt'],
  ['.NET third-party notices', 'dotnet-notices.txt'],
]

export function guide(s) {
  return `<div class="guide">
    <div class="guideLead"><small>GRACEBOUND &nbsp; / &nbsp; ${esc(s.version || '1.0.1')}</small>
    <h3>Your character, your next step</h3>
    <p>Keep Gracebound open while you play. It checks for a new Steam save every three seconds and reads it when the game finishes writing.</p></div>
    <div class="guideRows">
      <section>${icon('folder',21)}<div><strong>Find your character</strong>
        <p>Open the top-right character menu. The first selection is the slot with the most playtime. If your save is missing, use <b>Settings → Choose file</b> and select <b>ER0000.sl2</b> in your Steam ID folder under <b>%APPDATA%\\EldenRing</b>.</p></div></section>
      <section>${icon('book',21)}<div><strong>Choose a goal</strong>
        <p>Open <b>Build library</b> to track a preset or design your own. <b>Progression</b> shows the next levels, rune costs, missing gear and upgrade materials. Location hints can be hidden in Settings.</p></div></section>
      <section>${icon('blades',21)}<div><strong>Compare what you own</strong>
        <p>Use <b>Loadout optimizer</b> to rank eligible gear by damage, survival, balanced PvE or PvP. Try a kit in <b>Simulator</b> before changing equipment in the game. Rankings are estimates.</p></div></section>
      <section>${icon('shield',21)}<div><strong>Keep your data private</strong>
        <p>Gracebound reads saves without editing them. Builds, history and optional backups stay under <b>%LOCALAPPDATA%\\Gracebound</b> on this PC. To share the app, send just the executable.</p></div></section>
    </div>
    <div class="guideKeys"><span><kbd>F1</kbd> Help</span><span><kbd>F5</kbd> Refresh</span><span><kbd>Ctrl + F</kbd> Inventory</span></div>
    <div class="actions">${btn('notices','Credits & licenses','link')}
    ${btn('nav',s.ch?'View builds':'Open settings','gold',s.ch?'builds':'settings')}</div>
    </div>`
}

export async function loadNotices() {
  const sections = await Promise.all(notices.map(async ([name,file])=>{
    const response = await fetch(file)
    if(!response.ok)throw new Error('Unable to open '+name)
    const text=await response.text()
    if(!text.trim())throw new Error('Missing notice for '+name)
    return `<details class="steps license"><summary>${esc(name)}</summary><pre>${esc(text)}</pre></details>`
  }))
  return `<p>Gracebound is an unofficial companion. Elden Ring and Shadow of the Erdtree belong to their respective rights holders.</p>
    <p>Weapon tables use Tom Clark’s calculator. Other factual references include Daniel Kinsner’s build calculator, Paramdex, veeenu’s item IDs, EIP Gaming, Eldenpedia, er-guide and the Elden Ring Save Manager format documentation. The illustrations were made specifically for Gracebound.</p>
    ${sections.join('')}
    <div class="actions">${btn('help','Back to quick start','ghost')}</div>`
}

