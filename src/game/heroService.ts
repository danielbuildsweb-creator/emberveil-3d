import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  computeDerivedStats,
  getHeroTitle,
  HERO_CLASSES,
  makeItemUid,
} from './catalog';
import { HeroClassId, HeroDocument, LeaderboardEntry } from './types';

export function buildNewHero(ownerId: string, rawName: string, heroClass: HeroClassId): HeroDocument {
  const cls = HERO_CLASSES[heroClass];
  const now = Date.now();
  const stripped = rawName.trim().replace(/[^a-zA-Z0-9 '._-]/g, '').slice(0, 24);
  const cleanName = stripped.length >= 2 ? stripped : 'Ashen Wanderer';

  const wpnUid = makeItemUid('wpn');
  const armUid = makeItemUid('arm');
  const potUid = makeItemUid('pot');
  const manaPotUid = makeItemUid('mp');

  const draft: HeroDocument = {
    ownerId,
    name: cleanName,
    heroClass,
    level: 1,
    xp: 0,
    gold: 110,
    hp: cls.baseHp,
    maxHp: cls.baseHp,
    mana: cls.baseMana,
    maxMana: cls.baseMana,
    energy: 100,
    maxEnergy: 100,
    lastEnergyTick: now,
    statPoints: 0,
    stats: { ...cls.baseStats },
    equipped: {
      weapon: wpnUid,
      armor: armUid,
      relic: null,
    },
    inventory: [
      { uid: wpnUid, itemId: cls.starterWeapon, qty: 1, upgrade: 0 },
      { uid: armUid, itemId: cls.starterArmor, qty: 1, upgrade: 0 },
      { uid: potUid, itemId: 'pot_crimson_small', qty: 3, upgrade: 0 },
      { uid: manaPotUid, itemId: 'pot_mana_tonic', qty: 2, upgrade: 0 },
    ],
    completedQuests: [],
    battlesWon: 0,
    battlesLost: 0,
    createdAt: now,
    updatedAt: now,
  };

  const derived = computeDerivedStats(draft);
  return {
    ...draft,
    hp: derived.maxHp,
    maxHp: derived.maxHp,
    mana: derived.maxMana,
    maxMana: derived.maxMana,
  };
}

export async function loadHero(ownerId: string): Promise<HeroDocument | null> {
  const path = `heroes/${ownerId}`;
  try {
    const snap = await getDoc(doc(db, 'heroes', ownerId));
    if (!snap.exists()) return null;
    return snap.data() as HeroDocument;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveHero(hero: HeroDocument): Promise<HeroDocument> {
  const now = Date.now();
  const derived = computeDerivedStats(hero);
  const clampedHero: HeroDocument = {
    ...hero,
    hp: Math.max(0, Math.min(derived.maxHp, Math.round(hero.hp))),
    maxHp: derived.maxHp,
    mana: Math.max(0, Math.min(derived.maxMana, Math.round(hero.mana))),
    maxMana: derived.maxMana,
    energy: Math.max(0, Math.min(hero.maxEnergy, Math.round(hero.energy))),
    gold: Math.max(0, Math.round(hero.gold)),
    xp: Math.max(0, Math.round(hero.xp)),
    level: Math.max(1, Math.min(99, Math.round(hero.level))),
    statPoints: Math.max(0, Math.round(hero.statPoints)),
    battlesWon: Math.max(0, Math.round(hero.battlesWon)),
    battlesLost: Math.max(0, Math.round(hero.battlesLost)),
    updatedAt: Math.max(hero.createdAt, now),
  };

  const boardRow: LeaderboardEntry = {
    ownerId: clampedHero.ownerId,
    name: clampedHero.name,
    heroClass: clampedHero.heroClass,
    level: clampedHero.level,
    power: derived.power,
    battlesWon: clampedHero.battlesWon,
    title: getHeroTitle(clampedHero),
    updatedAt: clampedHero.updatedAt,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'heroes', hero.ownerId), clampedHero);
    batch.set(doc(db, 'leaderboard', hero.ownerId), boardRow);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `heroes/${hero.ownerId}`);
  }

  return clampedHero;
}

export async function deleteHero(ownerId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'heroes', ownerId));
    batch.delete(doc(db, 'leaderboard', ownerId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `heroes/${ownerId}`);
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const q = query(collection(db, 'leaderboard'), orderBy('power', 'desc'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leaderboard');
  }
}
