# Gracebound data and credits

Gracebound is an unofficial companion. Elden Ring and Shadow of the Erdtree belong to their respective rights holders. The app contains original code and illustrations, factual game tables and third-party components listed below. It does not use extracted game images, sound or music.

## Save format and game mechanics

- The [Elden Ring Save Manager format reference](https://elden-ring-save-manager.readthedocs.io/en/stable/technical/save-format/elden-ring/) describes the PC container, profile, inventory and equipment structures. Gracebound has its own read-only C# reader. The reader uses in-file checksums for completeness and validates names and levels against the profile. It supports the shorter equipment header in the older slot versions encountered in testing.
- The [rune cost table](https://eldenringlevelcalculator.netlify.app/rune-cost-per-level/) provides a cross-check for individual level costs and the full 1–713 total. The planner uses saved level for prices and never infers a replacement level from the attributes.
- [Bandai Namco’s advanced stats guide](https://www.bandainamcoent.com/news/elden-ring-introduction-part-2-advanced-stats) covers equip load and rolling. The model tests strict cutoffs of 30%, 70% and 100%. [Eldenpedia on weight](https://eldenring.wiki.gg/wiki/Weight) provides additional background.
- Starting attributes draw on [EIP Gaming](https://eip.gg/elden-ring/guides/classes/) and the [published Idus Knight and Heavy Knight stats](https://www.pcgamer.com/games/rpg/fromsoftware-reveals-final-stats-of-new-elden-ring-classes-and-one-of-them-already-got-a-tiny-nerf/).
- Upgrade and item reminders use game facts from [Eldenpedia](https://eldenring.wiki.gg/wiki/Smithing_Stone), [EIP Gaming](https://eip.gg/elden-ring/db/steel-helm/), [talisman locations](https://www.powerpyx.com/elden-ring-all-talisman-locations/) and [Graven talisman compatibility](https://eldenring.wiki.gg/wiki/Graven-School_Talismans). Presets, individual progression hints, explanations and ranking weights are original to this tracker.

## Bundled data

The source project has pinned upstream revisions, file paths and SHA-256 checksums in `tools/sources.json`. Network access is needed to refresh missing build inputs. Gracebound itself uses the embedded catalog.

| Reference | Use |
|---|---|
| [Tom Clark’s Elden Ring Weapon Calculator](https://github.com/ThomasJClark/elden-ring-weapon-calculator/tree/3539d87e446f3b9d5b94157f8a2023e28ffea7d2) | Regulation 1.17 weapon data, scaling and reinforcement curves, status buildup, spell catalysts and an independent implementation for regression tests. [MIT license](weapon-data-license.txt) |
| [Daniel Kinsner's build calculator](https://github.com/DanielKinsner/elden-ring-build-calc) | Numeric weights, armor protection, poise, accessory groups, spell requirements and base resource tables, primarily 1.16. Additional 1.17 equipment values were entered separately. |
| [Paramdex](https://github.com/soulsmods/Paramdex/tree/master/ER/Names) and [additional item IDs](https://github.com/veeenu/eldenring-practice-tool) | Mappings between in-game numbers and item names. Only factual tables are used. |
| [er-guide contributors](https://github.com/aether-auto/er-guide) | Names of regions and nearby route stops, item classification and some shield values. A suggested route indicates an area to investigate. [MIT license](guide-license.txt) |

The bundled release contains 3,731 item records, 3,295 weapon and affinity combinations and 1,146 records with suggested routes. Counts include distinct upgrade records for some items. A separate set of hints covers all equipment milestones in the 20 presets. The data tables do not update automatically with new game patches.

## Desktop components and visuals

- [Cinzel](https://github.com/NDISCOVER/Cinzel) by the Cinzel Project Authors. [SIL Open Font License 1.1](Cinzel-OFL.txt).
- Microsoft .NET 10.0.16 and Windows Desktop Runtime. [Runtime license](dotnet-license.txt), [desktop license](desktop-license.txt) and [third-party notices](dotnet-notices.txt).
- Microsoft Edge WebView2 SDK 1.0.3912.50. [License](webview2-license.txt) and [notice](webview2-notice.txt). The Evergreen runtime is a separate system component.
- The four built-in illustrations were generated specifically for Gracebound with the built-in imagegen tool. The source project includes `docs/artwork.md` with all prompts and images. The application icon and interface symbols use original vector shapes.

## Validation scope

The Windows release was tested with PC save slots in formats 71, 72 and 262. All equipment instance links resolved during testing. Unidentified items remain visible by number, including goods ID 166.

The weapon tests compare 118,596 combinations of stats, handling and upgrades with the pinned reference calculator. They check individual damage and status channels, casting power and requirements. Agreement validates implementation of that data model. It cannot predict combat against a particular enemy. The recommender is a separate heuristic. Accessory conditions, off-hand utility, PvP pressure, class preference and armor value involve judgment.
