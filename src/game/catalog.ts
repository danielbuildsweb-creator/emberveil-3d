import {
  DerivedStats,
  HeroClassDef,
  HeroClassId,
  HeroDocument,
  InventoryEntry,
  ItemDef,
  QuestDef,
  RegionDef,
} from './types';

export const ENERGY_REGEN_MS = 1000 * 60 * 3; // 1 energy every 3 minutes
export const MAX_INVENTORY_SIZE = 50;

export const HERO_CLASSES: Record<HeroClassId, HeroClassDef> = {
  warden: {
    id: 'warden',
    name: 'Iron Warden',
    archetype: 'Vanguard Knight',
    tagline: 'Unbroken steel forged for prolonged battles and shield walls.',
    portrait: '/assets/hero_warden.jpg',
    baseStats: { str: 8, int: 3, agi: 4, vit: 9 },
    baseHp: 130,
    baseMana: 45,
    starterWeapon: 'wpn_iron_blade',
    starterArmor: 'arm_watch_mail',
    skills: [
      {
        id: 'sk_sun_cleave',
        name: 'Sunder Cleave',
        manaCost: 14,
        description: 'A crushing broadsword blow dealing 1.65x damage.',
        kind: 'heavy',
        powerMult: 1.65,
      },
      {
        id: 'sk_bastion',
        name: 'Aegis Oath',
        manaCost: 16,
        description: 'Raise your guard for 2 turns (-50% dmg) and mend 20% HP.',
        kind: 'guard',
        powerMult: 0,
        armorBonus: 0.5,
        healPct: 0.2,
      },
    ],
  },
  arcanist: {
    id: 'arcanist',
    name: 'Ember Arcanist',
    archetype: 'Pyre Spellcaster',
    tagline: 'Commands lantern fire and ancient wards to incinerate foes.',
    portrait: '/assets/hero_arcanist.jpg',
    baseStats: { str: 3, int: 10, agi: 5, vit: 6 },
    baseHp: 98,
    baseMana: 85,
    starterWeapon: 'wpn_ash_staff',
    starterArmor: 'arm_ember_cloak',
    skills: [
      {
        id: 'sk_pyre_bolt',
        name: 'Cinder Lance',
        manaCost: 18,
        description: 'Seared flame bolt for 1.8x damage that scorches for 3 turns.',
        kind: 'burn',
        powerMult: 1.8,
        burnDamage: 9,
      },
      {
        id: 'sk_hearth_mend',
        name: 'Lantern Mend',
        manaCost: 22,
        description: 'Restore 38% of your maximum HP with warm hearthlight.',
        kind: 'heal',
        powerMult: 0,
        healPct: 0.38,
      },
    ],
  },
  nightblade: {
    id: 'nightblade',
    name: 'Nightblade',
    archetype: 'Shadow Duelist',
    tagline: 'Strikes first from the mist with twin blades and lethal crits.',
    portrait: '/assets/hero_nightblade.jpg',
    baseStats: { str: 6, int: 4, agi: 10, vit: 6 },
    baseHp: 108,
    baseMana: 55,
    starterWeapon: 'wpn_twin_dirks',
    starterArmor: 'arm_mist_leathers',
    skills: [
      {
        id: 'sk_viper_flurry',
        name: 'Twin Fang',
        manaCost: 14,
        description: 'Swift double cut with +35% crit chance and 1.55x damage.',
        kind: 'crit',
        powerMult: 1.55,
        critBonus: 0.35,
      },
      {
        id: 'sk_smoke_step',
        name: 'Veil Step',
        manaCost: 14,
        description: 'Evade into ash smoke (-50% incoming dmg for 2 turns) and cut for 0.85x.',
        kind: 'guard',
        powerMult: 0.85,
        armorBonus: 0.5,
      },
    ],
  },
};

export const ITEMS: Record<string, ItemDef> = {
  // Starter & Common Weapons
  wpn_iron_blade: {
    id: 'wpn_iron_blade',
    name: 'Watchman Broadsword',
    kind: 'weapon',
    rarity: 'common',
    price: 45,
    sellPrice: 18,
    atk: 6,
    description: 'Dependable tempered steel issued to Citadel wardens.',
    shopAvailable: true,
    classAffinity: 'warden',
  },
  wpn_ash_staff: {
    id: 'wpn_ash_staff',
    name: 'Ashwood Lantern Staff',
    kind: 'weapon',
    rarity: 'common',
    price: 45,
    sellPrice: 18,
    atk: 7,
    maxMana: 12,
    description: 'Carved pine channel housing a stubborn ember core.',
    shopAvailable: true,
    classAffinity: 'arcanist',
  },
  wpn_twin_dirks: {
    id: 'wpn_twin_dirks',
    name: 'Roadside Twin Dirks',
    kind: 'weapon',
    rarity: 'common',
    price: 45,
    sellPrice: 18,
    atk: 6,
    critPct: 5,
    description: 'Balanced curved daggers suited to narrow alleys.',
    shopAvailable: true,
    classAffinity: 'nightblade',
  },
  // Rare Weapons
  wpn_briar_edge: {
    id: 'wpn_briar_edge',
    name: 'Briarfang Sabre',
    kind: 'weapon',
    rarity: 'rare',
    price: 160,
    sellPrice: 65,
    atk: 13,
    critPct: 6,
    description: 'Serrated hunting blade salvaged from Ashen stalkers.',
    shopAvailable: true,
  },
  wpn_pyre_rod: {
    id: 'wpn_pyre_rod',
    name: 'Runed Brass Scepter',
    kind: 'weapon',
    rarity: 'rare',
    price: 190,
    sellPrice: 78,
    atk: 15,
    maxMana: 24,
    description: 'Conducts volatile sparks with crisp precision.',
    shopAvailable: true,
  },
  // Epic & Legendary Weapons
  wpn_vault_halberd: {
    id: 'wpn_vault_halberd',
    name: 'Vaultkeeper Halberd',
    kind: 'weapon',
    rarity: 'epic',
    price: 380,
    sellPrice: 150,
    atk: 24,
    def: 4,
    critPct: 8,
    description: 'Heavy bronze polearm prized by ancient automatons.',
    shopAvailable: true,
  },
  wpn_drake_fang: {
    id: 'wpn_drake_fang',
    name: 'Cindermaw Greatsword',
    kind: 'weapon',
    rarity: 'legendary',
    price: 720,
    sellPrice: 300,
    atk: 38,
    critPct: 14,
    maxHp: 30,
    description: 'Forged from cooling obsidian scales and dragonfire.',
  },

  // Armor
  arm_watch_mail: {
    id: 'arm_watch_mail',
    name: 'Borderland Chainmail',
    kind: 'armor',
    rarity: 'common',
    price: 40,
    sellPrice: 16,
    def: 5,
    maxHp: 15,
    description: 'Riveted iron rings layered over boiled wool.',
    shopAvailable: true,
  },
  arm_ember_cloak: {
    id: 'arm_ember_cloak',
    name: 'Sootweave Vestments',
    kind: 'armor',
    rarity: 'common',
    price: 40,
    sellPrice: 16,
    def: 3,
    maxHp: 10,
    maxMana: 15,
    description: 'Heat-resistant cloth embroidered with brass thread.',
    shopAvailable: true,
  },
  arm_mist_leathers: {
    id: 'arm_mist_leathers',
    name: 'Oiled Scout Leathers',
    kind: 'armor',
    rarity: 'common',
    price: 40,
    sellPrice: 16,
    def: 4,
    critPct: 4,
    description: 'Silent darkened hide built for rapid movement.',
    shopAvailable: true,
  },
  arm_barkplate: {
    id: 'arm_barkplate',
    name: 'Charred Barkplate',
    kind: 'armor',
    rarity: 'rare',
    price: 175,
    sellPrice: 70,
    def: 11,
    maxHp: 36,
    description: 'Hardened ancient timber bound in dark bronze straps.',
    shopAvailable: true,
  },
  arm_bronze_aegis: {
    id: 'arm_bronze_aegis',
    name: 'Sentinel Plate',
    kind: 'armor',
    rarity: 'epic',
    price: 360,
    sellPrice: 145,
    def: 19,
    maxHp: 65,
    description: 'Tarnished clockwork cuirass imbued with lingering wards.',
    shopAvailable: true,
  },
  arm_wyrm_mantle: {
    id: 'arm_wyrm_mantle',
    name: 'Obsidian Wyrmplate',
    kind: 'armor',
    rarity: 'legendary',
    price: 700,
    sellPrice: 290,
    def: 28,
    maxHp: 105,
    maxMana: 20,
    description: 'Scale-forged bastion impervious to mortal flame.',
  },

  // Relics
  rel_ember_charm: {
    id: 'rel_ember_charm',
    name: 'Kindled Brass Locket',
    kind: 'relic',
    rarity: 'rare',
    price: 140,
    sellPrice: 55,
    atk: 4,
    maxHp: 22,
    critPct: 4,
    description: 'A warm talisman humming softly near danger.',
    shopAvailable: true,
  },
  rel_lantern_seal: {
    id: 'rel_lantern_seal',
    name: 'Wraith-Lantern Signet',
    kind: 'relic',
    rarity: 'epic',
    price: 320,
    sellPrice: 130,
    atk: 9,
    def: 5,
    maxMana: 28,
    description: 'A spectral seal that channels fallen knights’ resolve.',
    shopAvailable: true,
  },
  rel_crown_cinder: {
    id: 'rel_crown_cinder',
    name: 'Heart of the Ember',
    kind: 'relic',
    rarity: 'legendary',
    price: 680,
    sellPrice: 280,
    atk: 16,
    def: 10,
    maxHp: 60,
    critPct: 10,
    description: 'A pulsing volcanic ember sworn to the Citadel Sovereign.',
  },

  // Potions
  pot_crimson_small: {
    id: 'pot_crimson_small',
    name: 'Crimson Vial',
    kind: 'potion',
    rarity: 'common',
    price: 25,
    sellPrice: 10,
    healHp: 55,
    description: 'Restores 55 HP during combat or in your Sanctum.',
    shopAvailable: true,
  },
  pot_crimson_grand: {
    id: 'pot_crimson_grand',
    name: 'Grand Ember Draught',
    kind: 'potion',
    rarity: 'rare',
    price: 65,
    sellPrice: 26,
    healHp: 145,
    description: 'Restores 145 HP with potent distilled emberroot.',
    shopAvailable: true,
  },
  pot_mana_tonic: {
    id: 'pot_mana_tonic',
    name: 'Azure Tonic',
    kind: 'potion',
    rarity: 'common',
    price: 30,
    sellPrice: 12,
    restoreMana: 45,
    description: 'Restores 45 Mana for casting decisive skills.',
    shopAvailable: true,
  },
};

export const REGIONS: RegionDef[] = [
  {
    id: 'woods',
    name: 'Ashen Woods',
    subtitle: 'Smoldering pines haunted by bark-beasts and scavengers',
    banner: '/assets/region_woods.jpg',
    levelRange: 'Lv. 1–4',
  },
  {
    id: 'vault',
    name: 'Sunken Vault',
    subtitle: 'Flooded bronze halls guarded by restless iron sentinels',
    banner: '/assets/region_vault.jpg',
    levelRange: 'Lv. 4–8',
  },
  {
    id: 'citadel',
    name: 'Ember Citadel',
    subtitle: 'High cliff ramparts crowned by the slumbering Ember Drake',
    banner: '/assets/realm_banner.jpg',
    levelRange: 'Lv. 7–12+',
  },
];

export const QUESTS: QuestDef[] = [
  {
    id: 'q_woods_1',
    regionId: 'woods',
    order: 1,
    name: 'Wayshrine Ambush',
    summary: 'Drive off a goblin raider preying on lantern-bearers along the forest path.',
    recommendedLevel: 1,
    energyCost: 10,
    xpReward: 48,
    goldMin: 24,
    goldMax: 38,
    enemy: {
      id: 'en_goblin_scout',
      name: 'Ash-Cave Marauder',
      title: 'Scavenger Raider',
      image: '/assets/monster_goblin.jpg',
      maxHp: 68,
      atk: 11,
      def: 2,
      moves: [
        { name: 'Rust Cleave', damageMult: 1, telegraph: 'Prepares a jagged swing', kind: 'attack' },
        { name: 'Wild Hack', damageMult: 1.35, telegraph: 'Winds up a reckless chop!', kind: 'heavy' },
      ],
    },
    loot: [
      { itemId: 'pot_crimson_small', chance: 0.45 },
      { itemId: 'rel_ember_charm', chance: 0.16 },
    ],
  },
  {
    id: 'q_woods_2',
    regionId: 'woods',
    order: 2,
    name: 'Howl in the Cinders',
    summary: 'Track a charred bark-wolf hunting near the broken northern timber bridge.',
    recommendedLevel: 2,
    energyCost: 12,
    xpReward: 78,
    goldMin: 40,
    goldMax: 62,
    requiresQuestId: 'q_woods_1',
    enemy: {
      id: 'en_ash_stalker',
      name: 'Ashen Stalker',
      title: 'Bark-Bound Hound',
      image: '/assets/monster_stalker.jpg',
      maxHp: 105,
      atk: 16,
      def: 4,
      moves: [
        { name: 'Splinter Bite', damageMult: 1.0, telegraph: 'Crouches to lunge', kind: 'attack' },
        { name: 'Ember Pounce', damageMult: 1.4, telegraph: 'Bares burning fangs!', kind: 'heavy' },
        { name: 'Moss Regrowth', damageMult: 0, telegraph: 'Draws sap from the ash', kind: 'recover', healPct: 0.12 },
      ],
    },
    loot: [
      { itemId: 'wpn_briar_edge', chance: 0.25 },
      { itemId: 'arm_barkplate', chance: 0.22 },
      { itemId: 'pot_crimson_small', chance: 0.5 },
    ],
  },
  {
    id: 'q_vault_1',
    regionId: 'vault',
    order: 3,
    name: 'Lanterns Beneath Water',
    summary: 'Descend the flooded stairs and quiet the ironbound wraith patrolling the nave.',
    recommendedLevel: 4,
    energyCost: 14,
    xpReward: 125,
    goldMin: 68,
    goldMax: 95,
    requiresQuestId: 'q_woods_2',
    enemy: {
      id: 'en_crypt_wraith',
      name: 'Ironbound Wraith',
      title: 'Lantern Bearer',
      image: '/assets/monster_wraith.jpg',
      maxHp: 158,
      atk: 23,
      def: 7,
      moves: [
        { name: 'Spectral Slash', damageMult: 1.0, telegraph: 'Raises a pale iron blade', kind: 'attack' },
        { name: 'Lantern Flare', damageMult: 1.45, telegraph: 'Channels blinding amber fire!', kind: 'curse' },
      ],
    },
    loot: [
      { itemId: 'wpn_pyre_rod', chance: 0.24 },
      { itemId: 'rel_lantern_seal', chance: 0.2 },
      { itemId: 'pot_crimson_grand', chance: 0.35 },
    ],
  },
  {
    id: 'q_vault_2',
    regionId: 'vault',
    order: 4,
    name: 'The Bronze Guardian',
    summary: 'Challenge the towering automaton that seals the ancient reliquary gate.',
    recommendedLevel: 5,
    energyCost: 16,
    xpReward: 185,
    goldMin: 95,
    goldMax: 138,
    requiresQuestId: 'q_vault_1',
    enemy: {
      id: 'en_vault_sentinel',
      name: 'Vault Sentinel',
      title: 'Reliquary Boss',
      image: '/assets/monster_sentinel.jpg',
      maxHp: 225,
      atk: 29,
      def: 11,
      isBoss: true,
      moves: [
        { name: 'Halberd Sweep', damageMult: 1.0, telegraph: 'Sweeps the vaulted hall', kind: 'attack' },
        { name: 'Gilded Judgment', damageMult: 1.55, telegraph: 'Charges rune-lit halberd!', kind: 'heavy' },
        { name: 'Gear Repair', damageMult: 0, telegraph: 'Steam hisses from bronze joints', kind: 'recover', healPct: 0.1 },
      ],
    },
    loot: [
      { itemId: 'wpn_vault_halberd', chance: 0.3 },
      { itemId: 'arm_bronze_aegis', chance: 0.3 },
      { itemId: 'pot_crimson_grand', chance: 0.45 },
    ],
  },
  {
    id: 'q_citadel_1',
    regionId: 'citadel',
    order: 5,
    name: 'Bridge of Lanterns',
    summary: 'Force passage across the cliff bridge guarded by twin ash-sworn wraiths.',
    recommendedLevel: 7,
    energyCost: 18,
    xpReward: 245,
    goldMin: 130,
    goldMax: 180,
    requiresQuestId: 'q_vault_2',
    enemy: {
      id: 'en_citadel_wraith',
      name: 'Citadel Revenant',
      title: 'Sworn Warden of Ash',
      image: '/assets/monster_wraith.jpg',
      maxHp: 280,
      atk: 36,
      def: 13,
      moves: [
        { name: 'Chain Lash', damageMult: 1.05, telegraph: 'Whips glowing iron links', kind: 'attack' },
        { name: 'Funeral Flame', damageMult: 1.55, telegraph: 'Summons surging ash-flames!', kind: 'curse' },
      ],
    },
    loot: [
      { itemId: 'arm_bronze_aegis', chance: 0.25 },
      { itemId: 'rel_lantern_seal', chance: 0.28 },
      { itemId: 'pot_crimson_grand', chance: 0.5 },
    ],
  },
  {
    id: 'q_citadel_2',
    regionId: 'citadel',
    order: 6,
    name: 'Crown of the Ember Drake',
    summary: 'Ascend to the shattered keep and slay the molten dragon ruling Emberveil.',
    recommendedLevel: 8,
    energyCost: 22,
    xpReward: 390,
    goldMin: 210,
    goldMax: 310,
    requiresQuestId: 'q_citadel_1',
    enemy: {
      id: 'en_ember_drake',
      name: 'Vaelkor, Ember Drake',
      title: 'Sovereign Boss',
      image: '/assets/monster_drake.jpg',
      maxHp: 395,
      atk: 45,
      def: 16,
      isBoss: true,
      moves: [
        { name: 'Obsidian Claw', damageMult: 1.0, telegraph: 'Rears towering talons', kind: 'attack' },
        { name: 'Molten Breath', damageMult: 1.65, telegraph: 'Throat ignites with liquid gold!', kind: 'heavy' },
        { name: 'Scale Hardening', damageMult: 0, telegraph: 'Coils inside burning ash', kind: 'recover', healPct: 0.1 },
      ],
    },
    loot: [
      { itemId: 'wpn_drake_fang', chance: 0.35 },
      { itemId: 'arm_wyrm_mantle', chance: 0.35 },
      { itemId: 'rel_crown_cinder', chance: 0.32 },
    ],
  },
];

export const SHOP_ITEM_IDS = Object.values(ITEMS)
  .filter((item) => item.shopAvailable)
  .sort((a, b) => a.price - b.price)
  .map((item) => item.id);

export function xpForLevel(level: number): number {
  return Math.floor(85 * Math.pow(level, 1.38));
}

export function getHeroTitle(hero: HeroDocument): string {
  if (hero.completedQuests.includes('q_citadel_2')) return 'Dragonslayer Sovereign';
  if (hero.completedQuests.includes('q_citadel_1')) return 'Citadel Ascendant';
  if (hero.completedQuests.includes('q_vault_2')) return 'Vaultbreaker';
  if (hero.completedQuests.includes('q_woods_2')) return 'Ashen Hunter';
  if (hero.level >= 3) return 'Lantern Warden';
  return 'Wandering Initiate';
}

export function getUpgradeCost(entry: InventoryEntry): number {
  const def = ITEMS[entry.itemId];
  if (!def || def.kind === 'potion') return 0;
  const base = Math.max(40, Math.floor(def.price * 0.45));
  return Math.floor(base * Math.pow(1.55, entry.upgrade));
}

export function getItemBonusAtUpgrade(def: ItemDef, upgrade: number) {
  const mult = 1 + upgrade * 0.22;
  return {
    atk: Math.round((def.atk ?? 0) * mult),
    def: Math.round((def.def ?? 0) * mult),
    maxHp: Math.round((def.maxHp ?? 0) * mult),
    maxMana: Math.round((def.maxMana ?? 0) * mult),
    critPct: def.critPct ? Math.round(def.critPct + upgrade * 1) : 0,
  };
}

export function computeDerivedStats(hero: HeroDocument): DerivedStats {
  const cls = HERO_CLASSES[hero.heroClass];
  let atk = 8 + hero.stats.str * 2.1 + hero.stats.int * (hero.heroClass === 'arcanist' ? 2.4 : 0.4) + hero.stats.agi * (hero.heroClass === 'nightblade' ? 1.8 : 0.5);
  let def = 3 + hero.stats.vit * 1.1 + hero.stats.str * 0.35;
  let maxHp = cls.baseHp + (hero.level - 1) * 14 + hero.stats.vit * 8;
  let maxMana = cls.baseMana + (hero.level - 1) * 6 + hero.stats.int * 5;
  let critChance = 8 + hero.stats.agi * 1.15;

  (['weapon', 'armor', 'relic'] as const).forEach((slot) => {
    const equippedUid = hero.equipped[slot];
    if (!equippedUid) return;
    const entry = hero.inventory.find((i) => i.uid === equippedUid);
    if (!entry) return;
    const defItem = ITEMS[entry.itemId];
    if (!defItem) return;
    const bonus = getItemBonusAtUpgrade(defItem, entry.upgrade);
    atk += bonus.atk;
    def += bonus.def;
    maxHp += bonus.maxHp;
    maxMana += bonus.maxMana;
    critChance += bonus.critPct;
  });

  const finalAtk = Math.round(atk);
  const finalDef = Math.round(def);
  const finalMaxHp = Math.round(maxHp);
  const finalMaxMana = Math.round(maxMana);
  const finalCrit = Math.min(60, Math.round(critChance));
  const power = Math.round(finalAtk * 5 + finalDef * 4 + finalMaxHp * 0.8 + finalMaxMana * 0.5 + finalCrit * 3 + hero.level * 12);

  return {
    atk: finalAtk,
    def: finalDef,
    maxHp: finalMaxHp,
    maxMana: finalMaxMana,
    critChance: finalCrit,
    power,
  };
}

export function makeItemUid(prefix = 'itm'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function regenerateEnergy(hero: HeroDocument, now = Date.now()): HeroDocument {
  if (hero.energy >= hero.maxEnergy) {
    return hero.lastEnergyTick === now ? hero : { ...hero, lastEnergyTick: now };
  }
  const elapsed = Math.max(0, now - hero.lastEnergyTick);
  const gained = Math.floor(elapsed / ENERGY_REGEN_MS);
  if (gained <= 0) return hero;
  const nextEnergy = Math.min(hero.maxEnergy, hero.energy + gained);
  const nextTick = nextEnergy >= hero.maxEnergy ? now : hero.lastEnergyTick + gained * ENERGY_REGEN_MS;
  return {
    ...hero,
    energy: nextEnergy,
    lastEnergyTick: nextTick,
  };
}
