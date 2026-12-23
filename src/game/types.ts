export type HeroClassId = 'warden' | 'arcanist' | 'nightblade';
export type ItemSlot = 'weapon' | 'armor' | 'relic';
export type ItemKind = ItemSlot | 'potion';
export type ItemRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface HeroStats {
  str: number;
  int: number;
  agi: number;
  vit: number;
}

export interface EquippedSlots {
  weapon: string | null;
  armor: string | null;
  relic: string | null;
}

export interface InventoryEntry {
  uid: string;
  itemId: string;
  qty: number;
  upgrade: number;
}

export interface HeroDocument {
  ownerId: string;
  name: string;
  heroClass: HeroClassId;
  level: number;
  xp: number;
  gold: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  energy: number;
  maxEnergy: number;
  lastEnergyTick: number;
  statPoints: number;
  stats: HeroStats;
  equipped: EquippedSlots;
  inventory: InventoryEntry[];
  completedQuests: string[];
  battlesWon: number;
  battlesLost: number;
  createdAt: number;
  updatedAt: number;
}

export interface LeaderboardEntry {
  ownerId: string;
  name: string;
  heroClass: HeroClassId;
  level: number;
  power: number;
  battlesWon: number;
  title: string;
  updatedAt: number;
}

export interface ClassSkill {
  id: string;
  name: string;
  manaCost: number;
  description: string;
  kind: 'strike' | 'heavy' | 'guard' | 'heal' | 'burn' | 'crit';
  powerMult: number;
  armorBonus?: number;
  healPct?: number;
  burnDamage?: number;
  critBonus?: number;
}

export interface HeroClassDef {
  id: HeroClassId;
  name: string;
  archetype: string;
  tagline: string;
  portrait: string;
  baseStats: HeroStats;
  baseHp: number;
  baseMana: number;
  starterWeapon: string;
  starterArmor: string;
  skills: ClassSkill[];
}

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  rarity: ItemRarity;
  price: number;
  sellPrice: number;
  atk?: number;
  def?: number;
  maxHp?: number;
  maxMana?: number;
  critPct?: number;
  healHp?: number;
  restoreMana?: number;
  description: string;
  shopAvailable?: boolean;
  classAffinity?: HeroClassId;
}

export interface EnemyMove {
  name: string;
  damageMult: number;
  telegraph: string;
  kind: 'attack' | 'heavy' | 'curse' | 'recover';
  healPct?: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  title: string;
  image: string;
  maxHp: number;
  atk: number;
  def: number;
  isBoss?: boolean;
  moves: EnemyMove[];
}

export interface QuestLootDrop {
  itemId: string;
  chance: number;
}

export interface QuestDef {
  id: string;
  regionId: 'woods' | 'vault' | 'citadel';
  order: number;
  name: string;
  summary: string;
  recommendedLevel: number;
  energyCost: number;
  xpReward: number;
  goldMin: number;
  goldMax: number;
  enemy: EnemyDef;
  loot: QuestLootDrop[];
  requiresQuestId?: string;
}

export interface RegionDef {
  id: 'woods' | 'vault' | 'citadel';
  name: string;
  subtitle: string;
  banner: string;
  levelRange: string;
}

export interface DerivedStats {
  atk: number;
  def: number;
  maxHp: number;
  maxMana: number;
  critChance: number;
  power: number;
}

export interface CombatLogLine {
  id: string;
  text: string;
  tone: 'player' | 'enemy' | 'heal' | 'crit' | 'system';
}

export interface FloatingText {
  id: string;
  text: string;
  target: 'enemy' | 'hero';
  tone: 'dmg' | 'crit' | 'heal' | 'miss' | 'shield';
}

export interface CombatState {
  quest: QuestDef;
  enemyHp: number;
  enemyMaxHp: number;
  enemyMoveIndex: number;
  enemyBurnTurns: number;
  heroGuardTurns: number;
  heroHp: number;
  heroMana: number;
  turn: number;
  busy: boolean;
  outcome: 'ongoing' | 'victory' | 'defeat' | 'fled';
  log: CombatLogLine[];
  rewards?: {
    xp: number;
    gold: number;
    leveledUp: boolean;
    newLevel: number;
    droppedItem?: ItemDef;
  };
}

export type ActiveTab = 'world' | 'sanctum' | 'quests' | 'bag' | 'forge' | 'legends';
