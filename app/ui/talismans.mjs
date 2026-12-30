// Short, original, qualitative reminders. Some effects are conditional and
// have different PvP values. Only modeled bonuses enter numeric projections.
export const effects = {}
const describe = (ids, text) => {
  for (const n of ids) effects[n] = text
}
describe([1000, 1001, 1002, 7000], 'Increases maximum HP.')
describe([1010, 1011, 1012, 7010], 'Increases maximum FP.')
describe([1020, 1021, 1022, 7020], 'Increases maximum stamina.')
describe([1030, 1031, 1032], 'Increases equip capacity, giving you room for heavier armor or weapons.')
describe([1040, 1041, 1042], 'Raises maximum HP, stamina and equipment capacity.')
describe([1050, 1051], 'Raises Vigor, Endurance, Strength and Dexterity. You also take more damage.')
describe([1220, 1221], 'Raises Mind, Intelligence, Faith and Arcane. You also take more damage.')
for (const [id, name] of [
  [1060, 'Strength'],
  [1070, 'Dexterity'],
  [1080, 'Intelligence'],
  [1090, 'Faith'],
  [8020, 'Arcane'],
])
  effects[id] = 'Adds five points of ' + name + ', up to the normal attribute cap.'
describe([1150, 7030], 'Speeds up stamina recovery between dodges, blocks and attacks.')
describe([1160, 1161, 7040], 'Adds robustness to resist blood loss and frostbite.')
describe([1170, 1171, 7050], 'Adds immunity to resist poison and scarlet rot.')
describe([1180, 1181, 7060], 'Adds focus to resist sleep and madness.')
describe([1190, 1191], 'Adds vitality to resist death blight.')
describe([1200, 1201, 7080], 'Improves immunity, robustness and focus together.')
describe([1230, 1231], 'Increases damage from weapon skills.')
describe([2080, 2081], 'Builds a temporary attack bonus as you land consecutive hits.')
describe([3000, 3001], 'Increases the damage of sorceries.')
describe([3040, 3050], 'Increases the damage of incantations.')
describe([4000, 4001, 4002, 4003], 'Reduces incoming physical damage. The effect is smaller against players.')
for (const [base, extra, type] of [
  [4010, 7090, 'magic'],
  [4020, 7100, 'fire'],
  [4030, 7110, 'lightning'],
  [4040, 7120, 'holy'],
  [4050, 7130, 'nonphysical'],
]) {
  describe([base, base + 1, base + 2, extra], 'Reduces incoming ' + type + ' damage.')
}
for (const [i, type] of ['magic', 'lightning', 'fire', 'holy'].entries())
  effects[2000 + 10 * i] = 'Increases ' + type + ' damage at the cost of physical protection.'
describe([5000, 7140], 'Each use of the crimson flask restores more HP.')
describe([5010, 7150], 'Each use of the cerulean flask restores more FP.')
Object.assign(effects, {
  1100: 'Increases item discovery when farming drops.',
  1110: 'Increases runes earned from defeated enemies.',
  1140: 'Adds two memory slots for spells.',
  1210: 'Reduces poise damage taken, making it harder to interrupt your attacks.',
  1250: 'Adds five Dexterity and builds attack power over consecutive hits.',
  2040: 'Increases attack power while your HP is critically low.',
  2050: 'Increases attack power while your HP is full.',
  2060: 'Improves piercing counterattacks against an enemy in its attack animation.',
  2070: 'Deals more stamina damage to enemies that are guarding.',
  2090: 'Increases critical damage from backstabs and ripostes.',
  2100: 'Increases effective bow range.',
  2110: 'Rewards a low absolute equipment weight with extra physical attack power.',
  2120: 'Strengthens the final strike in a chain of attacks.',
  2130: 'Improves fully charged heavy attacks.',
  2140: 'Increases attack damage while mounted.',
  2150: 'Adds damage to arrows and bolts.',
  2160: 'Briefly increases attack power after blood loss occurs nearby.',
  2170: 'Briefly increases attack power when poison or rot takes hold nearby.',
  2180: 'Increases damage from jumping attacks.',
  2190: 'Strengthens roar and breath attacks.',
  2200: 'Increases damage from a heavy attack performed immediately after blocking.',
  2210: 'Makes throwing pots more powerful.',
  2220: 'Increases the strength of damaging perfume consumables.',
  3060: 'Extends the duration of applicable spell effects.',
  3070: 'Shortens casting time until you reach the casting speed cap.',
  3080: 'Reduces spell FP costs at the expense of maximum HP.',
  3090: 'Boosts applicable charged spells and weapon skills.',
  4060: 'Reduces the damage you take from critical hits.',
  4070: 'Gives dodge rolls a larger invulnerability window. You take more damage if hit.',
  4080: 'Improves protection at critically low HP.',
  4090: 'Reduces damage taken while at full HP.',
  4100: 'Reduces stamina spent blocking attacks.',
  4110: 'Reduces damage from incoming headshots.',
  5020: 'Gradually restores HP over time.',
  5030: 'Restores HP when enemies die nearby.',
  5040: 'Restores HP after a sequence of hits.',
  5050: 'Restores HP on critical hits.',
  5060: 'Restores FP on critical hits.',
  6000: 'Quiets movement to help with stealth.',
  6010: 'Conceals you from distant players while crouching.',
  6020: 'Reduces the FP cost of weapon skills.',
  6040: 'Negates damage from survivable falls. Lethal drops still kill you.',
  6050: 'Encourages enemies to target you.',
  6060: 'Greatly increases the damage you receive.',
  6070: 'Breaks to prevent loss of held runes on death.',
  6080: 'Changes your multiplayer appearance to that of a host.',
  6090: 'Changes your multiplayer appearance to that of a cooperator.',
  6110: 'Restores FP when enemies die nearby.',
  8000: 'Gradually restores FP over time.',
  8010: 'Gives backsteps an invulnerability window, with a penalty to defense.',
  8030: 'Increases damage from kicking and stomping moves.',
  8040: 'Improves normal attacks when gripping a single weapon with both hands.',
  8050: 'Temporarily boosts attack power when an enemy falls nearby.',
  8060: 'Boosts attack power when madness occurs nearby.',
  8070: 'Increases the range and damage of arrows and bolts.',
  8090: 'Improves protection against nonphysical damage while guarding.',
  8100: 'Raises attack power when a summoned spirit dies.',
  8110: 'Increases damage from throwing weapons.',
  8120: 'Temporarily improves resistance after a status condition takes hold.',
  8130: 'Boosts attacks made out of a dodge roll or backstep.',
  8140: 'Increases damage from running attacks.',
  8150: 'Increases the damage of aimed precision shots.',
  8160: 'Boosts attack power when sleep occurs nearby.',
  8170: 'Increases the damage of magma attacks.',
  8180: 'Increases the damage of storm-based attacks.',
  8190: 'Maximizes casting speed, with a significant penalty to damage negation.',
  8200: 'Increases poise after using a flask of tears.',
  8210: 'Rewards heavy equip load with improved defenses.',
  8220: 'Boosts a stance attack after you hold that stance briefly.',
  8230: 'Temporarily boosts attack power after a critical hit.',
  8240: 'Combines Crucible dodge and backstep benefits with protection against criticals and headshots, at a defense cost.',
})
