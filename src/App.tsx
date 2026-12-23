import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { auth, redirectIfLoopbackIp } from './firebase';
import {
  computeDerivedStats,
  getUpgradeCost,
  HERO_CLASSES,
  ITEMS,
  makeItemUid,
  MAX_INVENTORY_SIZE,
  QUESTS,
  regenerateEnergy,
  xpForLevel,
} from './game/catalog';
import {
  buildNewHero,
  deleteHero,
  fetchLeaderboard,
  loadHero,
  saveHero,
} from './game/heroService';
import {
  ActiveTab,
  HeroClassId,
  HeroDocument,
  HeroStats,
  ItemDef,
  LeaderboardEntry,
  QuestDef,
} from './game/types';
import { AuthGate } from './components/AuthGate';
import { HeroCreator } from './components/HeroCreator';
import { WorldCanvas } from './components/WorldCanvas';
import { SanctumView } from './components/SanctumView';
import { QuestsView } from './components/QuestsView';
import { BagView } from './components/BagView';
import { ForgeView } from './components/ForgeView';
import { LegendsView } from './components/LegendsView';
import {
  IconBag,
  IconBolt,
  IconCoin,
  IconCrown,
  IconFlame,
  IconLogOut,
  IconShield,
  IconSwords,
} from './components/Icons';

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [hero, setHero] = useState<HeroDocument | null>(null);
  const [heroRefState, setHeroRefState] = useState<HeroDocument | null>(null);
  const heroRef = useRef<HeroDocument | null>(null);
  heroRef.current = heroRefState ?? hero;

  const [loadingHero, setLoadingHero] = useState(false);
  const [creatingHero, setCreatingHero] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('world');
  const [gearSubTab, setGearSubTab] = useState<'bag' | 'forge'>('bag');
  const [teleportQuestId, setTeleportQuestId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [appError, setAppError] = useState<string | null>(null);

  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);
  const [loadingLeaders, setLoadingLeaders] = useState(false);

  const toastTimer = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const loadLeaders = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoadingLeaders(true);
    try {
      const rows = await fetchLeaderboard();
      setLeaders(rows);
    } catch {
      notify('Could not refresh Hall of Legends.');
    } finally {
      setLoadingLeaders(false);
    }
  }, [notify]);

  const persistHero = useCallback(
    async (next: HeroDocument): Promise<HeroDocument | null> => {
      heroRef.current = next;
      setHeroRefState(next);
      setHero(next);
      try {
        const saved = await saveHero(next);
        heroRef.current = saved;
        setHeroRefState(saved);
        setHero(saved);
        return saved;
      } catch {
        setAppError('Could not save your hero progress. Check your connection and reload.');
        notify('Cloud save failed — please retry.');
        return null;
      }
    },
    [notify]
  );

  useEffect(() => {
    if (redirectIfLoopbackIp()) return;

    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAppError(null);
      if (!u) {
        heroRef.current = null;
        setHeroRefState(null);
        setHero(null);
        setLeaders([]);
        setAuthReady(true);
        setLoadingHero(false);
        return;
      }

      setLoadingHero(true);
      try {
        const existing = await loadHero(u.uid);
        if (existing) {
          const regen = regenerateEnergy(existing);
          heroRef.current = regen;
          setHeroRefState(regen);
          setHero(regen);
          if (regen.energy !== existing.energy) {
            await saveHero(regen);
          }
        } else {
          heroRef.current = null;
          setHeroRefState(null);
          setHero(null);
        }
      } catch {
        setAppError('Unable to load your hero profile. Reload the page to try again.');
      } finally {
        setLoadingHero(false);
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!hero) return;
    const id = window.setInterval(() => {
      setHero((curr) => (curr ? regenerateEnergy(curr) : curr));
    }, 30000);
    return () => window.clearInterval(id);
  }, [hero?.ownerId]);

  useEffect(() => {
    if (user && hero && activeTab === 'legends') {
      loadLeaders();
    }
  }, [activeTab, user, hero?.ownerId, loadLeaders]);

  const handleSignOut = async () => {
    if (Capacitor.isNativePlatform()) {
      try {
        await FirebaseAuthentication.signOut();
      } catch {
        // Proceed with web auth sign-out even if native session already cleared
      }
    }
    await signOut(auth);
  };

  const handleCreateHero = async (name: string, heroClass: HeroClassId) => {
    if (!user) return;
    setCreatingHero(true);
    try {
      const fresh = buildNewHero(user.uid, name, heroClass);
      const saved = await saveHero(fresh);
      heroRef.current = saved;
      setHeroRefState(saved);
      setHero(saved);
      setActiveTab('world');
      notify(`Welcome to Emberveil, ${saved.name}! Drag to orbit & fight!`);
    } catch {
      notify('Could not forge hero. Please try again.');
    } finally {
      setCreatingHero(false);
    }
  };

  const handleResetHero = async () => {
    if (!user || !hero) return;
    const confirmed = window.confirm(
      `Retire ${hero.name} (Lv. ${hero.level}) and forge a brand new hero? Your current gear and progress will be cleared.`
    );
    if (!confirmed) return;
    try {
      await deleteHero(user.uid);
      heroRef.current = null;
      setHeroRefState(null);
      setHero(null);
      notify('Your path begins anew.');
    } catch {
      notify('Could not retire hero right now.');
    }
  };

  const handleSpendStat = async (stat: keyof HeroStats) => {
    const curr = heroRef.current;
    if (!curr || curr.statPoints <= 0) return;
    const updated: HeroDocument = {
      ...curr,
      statPoints: curr.statPoints - 1,
      stats: { ...curr.stats, [stat]: curr.stats[stat] + 1 },
    };
    const derived = computeDerivedStats(updated);
    if (stat === 'vit') updated.hp = Math.min(derived.maxHp, updated.hp + 8);
    if (stat === 'int') updated.mana = Math.min(derived.maxMana, updated.mana + 5);
    await persistHero(updated);
    notify(`${stat.toUpperCase()} increased to ${updated.stats[stat]}!`);
  };

  const handleRestAtHearth = async () => {
    const curr = heroRef.current;
    if (!curr) return;
    const derived = computeDerivedStats(curr);
    const updated: HeroDocument = {
      ...curr,
      hp: derived.maxHp,
      mana: derived.maxMana,
    };
    await persistHero(updated);
    setTeleportQuestId('__SANCTUM__');
    setActiveTab('world');
    notify('Restored at the Sanctum Hearth!');
  };

  const handleEquipItem = async (entryUid: string) => {
    const curr = heroRef.current;
    if (!curr) return;
    const entry = curr.inventory.find((i) => i.uid === entryUid);
    if (!entry) return;
    const def = ITEMS[entry.itemId];
    if (!def || def.kind === 'potion') return;
    const updated: HeroDocument = {
      ...curr,
      equipped: { ...curr.equipped, [def.kind]: entry.uid },
    };
    const derived = computeDerivedStats(updated);
    updated.hp = Math.min(derived.maxHp, updated.hp);
    updated.mana = Math.min(derived.maxMana, updated.mana);
    await persistHero(updated);
    notify(`Equipped ${def.name}.`);
  };

  const consumePotionEntry = useCallback(
    (entryUid: string): { healHp: number; restoreMana: number } | null => {
      const curr = heroRef.current;
      if (!curr) return null;
      const entry = curr.inventory.find((i) => i.uid === entryUid);
      if (!entry || entry.qty <= 0) return null;
      const def = ITEMS[entry.itemId];
      if (!def || def.kind !== 'potion') return null;

      const derived = computeDerivedStats(curr);
      const nextHp = def.healHp ? Math.min(derived.maxHp, curr.hp + def.healHp) : curr.hp;
      const nextMana = def.restoreMana
        ? Math.min(derived.maxMana, curr.mana + def.restoreMana)
        : curr.mana;

      const nextInv = curr.inventory
        .map((i) => (i.uid === entryUid ? { ...i, qty: i.qty - 1 } : i))
        .filter((i) => i.qty > 0);

      persistHero({ ...curr, hp: nextHp, mana: nextMana, inventory: nextInv });
      notify(`Drank ${def.name}.`);
      return { healHp: def.healHp ?? 0, restoreMana: def.restoreMana ?? 0 };
    },
    [notify, persistHero]
  );

  const handleSellItem = async (entryUid: string) => {
    const curr = heroRef.current;
    if (!curr) return;
    const entry = curr.inventory.find((i) => i.uid === entryUid);
    if (!entry) return;
    const def = ITEMS[entry.itemId];
    if (!def) return;
    const value = Math.round(def.sellPrice * (1 + entry.upgrade * 0.4));
    const nextInv =
      def.kind === 'potion' && entry.qty > 1
        ? curr.inventory.map((i) => (i.uid === entryUid ? { ...i, qty: i.qty - 1 } : i))
        : curr.inventory.filter((i) => i.uid !== entryUid);
    await persistHero({ ...curr, gold: curr.gold + value, inventory: nextInv });
    notify(`Sold ${def.name} for ${value}g.`);
  };

  const addItemToInventory = (
    inv: HeroDocument['inventory'],
    itemId: string
  ): HeroDocument['inventory'] | null => {
    const def = ITEMS[itemId];
    if (!def) return inv;
    if (def.kind === 'potion') {
      const existing = inv.find((i) => i.itemId === itemId);
      if (existing) {
        return inv.map((i) => (i.uid === existing.uid ? { ...i, qty: i.qty + 1 } : i));
      }
    }
    if (inv.length >= MAX_INVENTORY_SIZE) return null;
    return [...inv, { uid: makeItemUid(), itemId, qty: 1, upgrade: 0 }];
  };

  const handleBuyItem = async (itemId: string) => {
    const curr = heroRef.current;
    if (!curr) return;
    const def = ITEMS[itemId];
    if (!def || curr.gold < def.price) return;
    const nextInv = addItemToInventory(curr.inventory, itemId);
    if (!nextInv) {
      notify('Your satchel is full (50/50). Sell an item first.');
      return;
    }
    await persistHero({ ...curr, gold: curr.gold - def.price, inventory: nextInv });
    notify(`Purchased ${def.name}.`);
  };

  const handleUpgradeItem = async (entryUid: string) => {
    const curr = heroRef.current;
    if (!curr) return;
    const entry = curr.inventory.find((i) => i.uid === entryUid);
    if (!entry || entry.upgrade >= 5) return;
    const cost = getUpgradeCost(entry);
    if (curr.gold < cost) return;
    const def = ITEMS[entry.itemId];
    const nextInv = curr.inventory.map((i) =>
      i.uid === entryUid ? { ...i, upgrade: i.upgrade + 1 } : i
    );
    await persistHero({ ...curr, gold: curr.gold - cost, inventory: nextInv });
    notify(`${def?.name ?? 'Item'} tempered to +${entry.upgrade + 1}!`);
  };

  // --- 3D WORLD COMBAT CALLBACKS ---
  const handleStartQuestIn3D = (questId: string) => {
    const q = QUESTS.find((x) => x.id === questId);
    if (!q) return;
    setTeleportQuestId(q.id);
    setActiveTab('world');
    notify(`Tracking ${q.enemy.name} — strike when ready!`);
  };

  const handleEnemyDefeated3D = useCallback(
    async (quest: QuestDef, heroHp: number, heroMana: number) => {
      const curr = heroRef.current;
      if (!curr) return;

      const goldEarned =
        quest.goldMin + Math.floor(Math.random() * (quest.goldMax - quest.goldMin + 1));
      let xp = curr.xp + quest.xpReward;
      let level = curr.level;
      let statPoints = curr.statPoints;
      let leveledUp = false;

      while (level < 99 && xp >= xpForLevel(level)) {
        xp -= xpForLevel(level);
        level += 1;
        statPoints += 3;
        leveledUp = true;
      }

      let droppedItem: ItemDef | undefined;
      let nextInv = curr.inventory;
      for (const drop of quest.loot) {
        if (Math.random() <= drop.chance) {
          const added = addItemToInventory(nextInv, drop.itemId);
          if (added) {
            nextInv = added;
            droppedItem = ITEMS[drop.itemId];
            break;
          }
        }
      }

      const completedQuests = curr.completedQuests.includes(quest.id)
        ? curr.completedQuests
        : [...curr.completedQuests, quest.id];

      const draft: HeroDocument = {
        ...curr,
        level,
        xp,
        gold: curr.gold + goldEarned,
        statPoints,
        inventory: nextInv,
        completedQuests,
        battlesWon: curr.battlesWon + 1,
        hp: heroHp,
        mana: heroMana,
      };
      const derived = computeDerivedStats(draft);
      if (leveledUp) {
        draft.hp = derived.maxHp;
        draft.mana = derived.maxMana;
      }

      await persistHero(draft);

      const parts = [`${quest.enemy.name} slain!`, `+${quest.xpReward} XP`, `+${goldEarned}g`];
      if (leveledUp) parts.push(`LEVEL ${level}! (+3 pts)`);
      if (droppedItem) parts.push(`Loot: ${droppedItem.name}`);
      notify(parts.join(' · '));
    },
    [notify, persistHero]
  );

  const handleHeroDefeated3D = useCallback(async () => {
    const curr = heroRef.current;
    if (!curr) return;
    const derived = computeDerivedStats(curr);
    await persistHero({
      ...curr,
      hp: Math.max(1, Math.round(derived.maxHp * 0.6)),
      mana: Math.round(derived.maxMana * 0.7),
      battlesLost: curr.battlesLost + 1,
    });
  }, [persistHero]);

  const handleHeroVitalsSync3D = useCallback(
    (hp: number, mana: number) => {
      const curr = heroRef.current;
      if (!curr) return;
      const derived = computeDerivedStats(curr);
      const nextHp = Math.max(1, Math.min(derived.maxHp, hp));
      const nextMp = Math.max(0, Math.min(derived.maxMana, mana));
      if (Math.abs(nextHp - curr.hp) < 4 && Math.abs(nextMp - curr.mana) < 4) return;
      const next = { ...curr, hp: nextHp, mana: nextMp };
      heroRef.current = next;
      setHeroRefState(next);
      setHero(next);
      saveHero(next).catch(() => {});
    },
    []
  );

  if (!authReady || loadingHero) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <div style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.12em', fontSize: '14px' }}>
          Entering Emberveil...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if (!hero) {
    return (
      <HeroCreator
        suggestedName={user.displayName?.split(' ')[0] ?? 'Alden'}
        submitting={creatingHero}
        onCreate={handleCreateHero}
        onSignOut={handleSignOut}
      />
    );
  }

  const cls = HERO_CLASSES[hero.heroClass];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-hero">
          <div className="topbar-avatar-wrap">
            <img src={cls.portrait} alt={hero.name} className="topbar-avatar" />
            <span className="level-pip">{hero.level}</span>
          </div>
          <div className="topbar-meta">
            <div className="topbar-name">{hero.name}</div>
            <div className="topbar-sub">{cls.name}</div>
          </div>
        </div>

        <div className="topbar-resources">
          <div className="resource-pill gold" title="Gold">
            <IconCoin size={13} />
            <span>{hero.gold}</span>
          </div>
          <div className="resource-pill energy" title="Energy">
            <IconBolt size={13} />
            <span>{hero.energy}</span>
          </div>
          <button
            id="btn-sign-out"
            type="button"
            className="icon-btn"
            onClick={handleSignOut}
            aria-label="Sign out"
            title="Sign out"
          >
            <IconLogOut size={16} />
          </button>
        </div>
      </header>

      {appError && (
        <div className="auth-error" role="alert" style={{ margin: '10px 14px 0', zIndex: 40 }}>
          {appError}
        </div>
      )}

      {/* Keep 3D world mounted so switching tabs is instantaneous with zero reload */}
      <div style={{ display: activeTab === 'world' ? 'block' : 'none' }}>
        <WorldCanvas
          hero={hero}
          teleportQuestId={teleportQuestId}
          onTeleportHandled={() => setTeleportQuestId(null)}
          onEnemyDefeated={handleEnemyDefeated3D}
          onHeroDefeated={handleHeroDefeated3D}
          onHeroVitalsSync={handleHeroVitalsSync3D}
          onConsumePotion={consumePotionEntry}
          onStatusToast={notify}
        />
      </div>

      {activeTab !== 'world' && (
        <main className="panel-overlay-scroll">
          {activeTab === 'sanctum' && (
            <SanctumView
              hero={hero}
              onSpendStat={handleSpendStat}
              onRestAtHearth={handleRestAtHearth}
              onNavigate={(tab) => {
                if (tab === 'bag' || tab === 'forge') {
                  setGearSubTab(tab);
                  setActiveTab('bag');
                } else {
                  setActiveTab(tab);
                }
              }}
              onStartQuest={handleStartQuestIn3D}
              onResetHero={handleResetHero}
            />
          )}

          {activeTab === 'quests' && (
            <QuestsView hero={hero} onStartQuest={handleStartQuestIn3D} />
          )}

          {activeTab === 'bag' && (
            <>
              <div className="pill-tabs">
                <button
                  type="button"
                  className={`pill-tab ${gearSubTab === 'bag' ? 'active' : ''}`}
                  onClick={() => setGearSubTab('bag')}
                >
                  Satchel
                </button>
                <button
                  type="button"
                  className={`pill-tab ${gearSubTab === 'forge' ? 'active' : ''}`}
                  onClick={() => setGearSubTab('forge')}
                >
                  Forge &amp; Shop
                </button>
              </div>

              {gearSubTab === 'bag' ? (
                <BagView
                  hero={hero}
                  onEquip={handleEquipItem}
                  onUsePotion={consumePotionEntry}
                  onSell={handleSellItem}
                />
              ) : (
                <ForgeView
                  hero={hero}
                  onBuyItem={handleBuyItem}
                  onUpgradeItem={handleUpgradeItem}
                />
              )}
            </>
          )}

          {activeTab === 'legends' && (
            <LegendsView
              entries={leaders}
              loading={loadingLeaders}
              myUid={user.uid}
              onRefresh={loadLeaders}
            />
          )}
        </main>
      )}

      <nav className="bottom-nav" aria-label="Game Navigation">
        <button
          id="nav-world"
          type="button"
          className={`nav-item ${activeTab === 'world' ? 'active' : ''}`}
          onClick={() => setActiveTab('world')}
        >
          <IconSwords size={20} />
          <span>World</span>
        </button>

        <button
          id="nav-sanctum"
          type="button"
          className={`nav-item ${activeTab === 'sanctum' ? 'active' : ''}`}
          onClick={() => setActiveTab('sanctum')}
        >
          <IconShield size={20} />
          <span>Hero</span>
          {hero.statPoints > 0 && <span className="nav-badge">{hero.statPoints}</span>}
        </button>

        <button
          id="nav-quests"
          type="button"
          className={`nav-item ${activeTab === 'quests' ? 'active' : ''}`}
          onClick={() => setActiveTab('quests')}
        >
          <IconFlame size={20} />
          <span>Quests</span>
        </button>

        <button
          id="nav-bag"
          type="button"
          className={`nav-item ${activeTab === 'bag' ? 'active' : ''}`}
          onClick={() => setActiveTab('bag')}
        >
          <IconBag size={20} />
          <span>Gear</span>
        </button>

        <button
          id="nav-legends"
          type="button"
          className={`nav-item ${activeTab === 'legends' ? 'active' : ''}`}
          onClick={() => setActiveTab('legends')}
        >
          <IconCrown size={20} />
          <span>Legends</span>
        </button>
      </nav>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};
