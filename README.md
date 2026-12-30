# Gracebound

**Plan your next level with the gear you already own.** Gracebound is an unofficial, read-only companion for the Steam edition of Elden Ring on Windows x64. It reads your save locally, tracks each character’s progress and suggests what to equip for your chosen build.

**[Download for Windows x64](https://github.com/werewolfmedia-tech/Gracebound/releases/download/v1.0.1/Gracebound-Setup-1.0.1-Windows-x64.exe)** · [Verify the installer](https://github.com/werewolfmedia-tech/Gracebound/releases/download/v1.0.1/Gracebound-Setup-1.0.1-SEND-SEPARATELY.txt) · [Release notes](https://github.com/werewolfmedia-tech/Gracebound/releases/tag/v1.0.1)

**[▶ Watch the 20-second walkthrough](https://werewolfmedia-tech.github.io/Gracebound/)** · [Download MP4](https://github.com/werewolfmedia-tech/Gracebound/releases/download/v1.0.1/Gracebound-20s.mp4) · [View full-size screenshot](docs/preview.png)

[![Play the Gracebound walkthrough. The overview shows an example Hero, suggested next level, equipment and build progress.](docs/preview.png)](https://werewolfmedia-tech.github.io/Gracebound/ "Watch the 20-second Gracebound walkthrough")

- Pick one of 20 preset goals or customize your own. See missing gear, rune costs and the materials you still need for upgrades.
- Compare loadouts for damage, survival, balanced PvE or PvP. Pin your favorite weapon and decide whether to include your storage chest.
- Try a respec in the simulator, review changes in your journal or hide location hints to avoid spoilers.

Gracebound reads completed saves from disk. It never edits your save, hooks the game process, asks for your Steam credentials or uploads your character data. You make equipment changes in the game.

## Get started on Windows

### Install Gracebound 1.0.1

1. Download the Windows installer above. The archive labeled **Source code** on GitHub is for developers.
2. Before opening the EXE, compare its SHA-256 with the value below. You can run the PowerShell command in the folder where you saved the installer. Stop if the values differ.
3. Keep **certificate trust unchecked** and choose **Install Gracebound**. Use the new desktop or Start menu shortcut to launch the app. [Preview the installer](docs/installer-preview.png).

```powershell
(Get-FileHash -LiteralPath '.\Gracebound-Setup-1.0.1-Windows-x64.exe' -Algorithm SHA256).Hash
```

Expected installer SHA-256 for v1.0.1

```text
B2C65AF48F72D3EB7577443D196B3BB5D3B171A014D77161EB28087757FC12FA
```

The installer is self-signed. Windows may show a [SmartScreen warning](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation). Keep Windows protections enabled. Certificate trust is optional, can affect other programs signed with the same key and persists after uninstall.

To repair shortcuts, close Gracebound and reopen Setup. To uninstall, find **Gracebound** in Windows Settings under **Apps**. Your saves, journal and backups stay in place.

### Build from source

With the .NET 10 SDK installed, open PowerShell in the repository root and run the following commands.

```powershell
dotnet publish .\app\Gracebound.csproj -c Release -o .\.work\published
.\.work\published\Gracebound.exe
```

For packaging and tests, see the [developer guide](docs/development.md). The app uses the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). No separate server or game plug-in is needed.

## First session

1. Open the character menu at top right. Gracebound initially selects the character with the most saved playtime. The slot number distinguishes characters with the same name. Once you select a slot, the app remembers it.
2. Open **Build library**. Pick a class preset, specialist build or Shadow of the Erdtree goal. Use **Details** to compare the requirements, then **Track goal**. **Customize** creates an editable copy of a preset. Your active goal and optimizer settings are saved per character.
3. Open **Progression**. The left column gives the next attributes to raise, rune prices and how many levels you can afford. The right column shows missing equipment and upgrades. Expand a weapon under **Upgrade materials** to see each step and the cumulative shortage. Use **Hide acquisition spoilers** to hide location and encounter hints. The names of items and builds stay visible.
4. Open **Loadout optimizer** and pick **Damage**, **Survival**, **Balanced PvE** or **PvP**. The default is Balanced PvE with medium load or lighter and carried equipment only. Pin a favorite weapon, specify handling or include the storage chest. Read **What to equip** and **Free these slots** together. Make any swaps in the game.
5. Select **Try in simulator** to experiment. **Use equipped** reloads your saved gear, including reserve weapons. **Use goal** previews likely end gear, limited by your unlocked talisman slots. **Save as goal** converts your preview into editable stat and equipment targets. Nothing in the simulator writes to Elden Ring.

## During play

- Leave Gracebound open or minimized. Every three seconds it checks the latest `ER0000.sl2` under `%APPDATA%\EldenRing`. It reads complete writes from disk, so the game may take time to reflect a change. Incomplete writes leave the previous valid snapshot on screen. Press **F5** to check again.
- Press **Ctrl+F** to search your inventory by name, category or ID. Filter by carried, equipped or stored items. Open a weapon to compare requirements, two-handed attack, scaling, its attached Ash of War and its next upgrade. **Build around this** fixes that weapon in the optimizer for this session. Press **Esc** to dismiss a dialog.
- Under **History**, all imported characters receive a baseline at first launch. New entries capture changes to level, attributes, equipment or item quantities, plus snapshots after 15 minutes of additional saved play. The newest 180 entries per character are retained, with up to 120 individual inventory changes per entry. History cannot reconstruct events before the first import or every intermediate event while the app was closed.
- To open another PC save, use **Settings → Choose file**. A manually selected `.sl2` or `.sl2.bak` remains selected until you choose **Use Steam save**. Copies outside the standard Steam paths get separate journals and active goals. A change to a shared custom build affects all characters tracking that build. The game installation directory is never needed.

## Planning assumptions

A build is a checklist of minimum attributes and equipment milestones. Extra points remain where you invested them. A target below your starting class is raised to that class's minimum. The default plan assumes leveling without rebirth. The simulator also permits lower allocations down to the class floor for testing a rebirth.

- The completion percentage weights planned stat investment above the class baseline at 65% and completed gear milestones at 35%. A single component gets full weight when the other is empty. An item can be carried or stored. The specified weapon upgrade and affinity must match. A socketed Ash of War counts as owned.
- Rune totals cover leveling. The stone planner shares available stones across targets in checklist order. It excludes smithing fees and shop costs. Each base item appears once in a goal. You can try two copies of the same weapon in the simulator.
- Attack rating is a pre-defense estimate. Damage mode prioritizes raw attack or casting power. Survival favors guarding and protection. Balanced PvE weighs class, playstyle, status effects and defense. PvP favors reach, weapon speed, pressure and poise. These are recommendations, with no guarantee of peak damage per second or performance against a particular opponent.
- Recommendations use current upgrades and conservative base-stat eligibility. Load projections include equipment weight and common stat and capacity talismans. Temporary buffs, active Great Runes, many conditional effects, special armor bonuses, opponent defenses and attack animations are outside the model. In-game vitals can therefore differ. If recorded level and attribute totals disagree, the saved level sets prices and actual saved attributes drive requirements.
- The catalog covers the base game and expansion. Weapons use regulation 1.17. Most other tables use 1.16 with additional equipment data. Presets have acquisition hints. Some custom items have only a route or no offline hint. Unidentified records remain visible by numeric ID and are excluded from recommendations. Illustrations represent item types and class archetypes.

## Local files and backups

Gracebound opens your source save for reading only. It never writes to the game directory, hooks the game process, equips items, restores backups or uploads the save. The desktop app serves embedded resources to a private WebView and needs no running web server.

| Path under `%LOCALAPPDATA%\Gracebound` | Purpose |
|---|---|
| `journal.json` | Custom builds, selected profiles, optimizer preferences, spoiler setting and recent history |
| `source.json` | Manually chosen path and automatic backup preference |
| `*.previous` | Prior copy of a settings or journal file |
| `Backups\` | Validated, complete save copies, including all slots |
| `WebView\` | Local browser runtime profile |

Automatic backups start **off**. **Settings → Back up now** creates a manual copy. Enabling automatic backup allows a copy on a new validated Steam import, at most once every 30 minutes. The app keeps the newest five automatic copies across the backup folder. It never rotates manual copies. Automatic backup excludes manually selected files. Treat the backups and journal as personal data. To inspect a backup without restoring it, use **Choose file** and then return to **Use Steam save**.

If the save is missing, create a character in the Steam PC game or choose a supported file. A persistent format or checksum warning means the app could not confirm the file is complete and compatible. Wait for the game to finish saving and try again. Console saves, modified save containers and Seamless Co-op formats are outside this build. The executable targets Windows x64. If the host runtime is missing, install Microsoft's [WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

## Support Gracebound

If you enjoy Gracebound and would like to support my work, you can [donate via PayPal](https://www.paypal.com/qrcodes/managed/8d4c940d-5861-4f04-ad86-0fae268c9d1b?utm_source=consweb_more) or scan the QR code below. Thank you!

<a href="https://www.paypal.com/qrcodes/managed/8d4c940d-5861-4f04-ad86-0fae268c9d1b?utm_source=consweb_more"><img src="docs/paypal-qr.png" width="200" alt="Scan or click to donate to Gracebound via PayPal"></a>

## Feedback and credits

If you [report a problem](https://github.com/werewolfmedia-tech/Gracebound/issues), include the app version, Windows version, what you tried and what happened. Keep save files, backup folders and journals private. Crop or redact account names, file paths and Steam IDs in screenshots.

See [data sources and notices](docs/sources.md) for credits, table versions and calculation references. Gracebound is a fan project with no affiliation to FromSoftware or Bandai Namco.
