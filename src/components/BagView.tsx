import React, { useState } from 'react';
import { getItemBonusAtUpgrade, ITEMS } from '../game/catalog';
import { HeroDocument, InventoryEntry } from '../game/types';
import { IconCoin } from './Icons';

interface BagViewProps {
  hero: HeroDocument;
  onEquip: (entryUid: string) => void;
  onUsePotion: (entryUid: string) => void;
  onSell: (entryUid: string) => void;
}

type Filter = 'all' | 'gear' | 'potion';

export const BagView: React.FC<BagViewProps> = ({ hero, onEquip, onUsePotion, onSell }) => {
  const [filter, setFilter] = useState<Filter>('all');

  const equippedSet = new Set(
    [hero.equipped.weapon, hero.equipped.armor, hero.equipped.relic].filter(Boolean) as string[]
  );

  const visibleEntries = hero.inventory
    .filter((entry) => {
      const def = ITEMS[entry.itemId];
      if (!def) return false;
      if (filter === 'gear') return def.kind !== 'potion';
      if (filter === 'potion') return def.kind === 'potion';
      return true;
    })
    .sort((a, b) => {
      const aEq = equippedSet.has(a.uid) ? 1 : 0;
      const bEq = equippedSet.has(b.uid) ? 1 : 0;
      if (aEq !== bEq) return bEq - aEq;
      return b.upgrade - a.upgrade;
    });

  const renderBonusChips = (entry: InventoryEntry) => {
    const def = ITEMS[entry.itemId];
    if (!def) return null;
    if (def.kind === 'potion') {
      return (
        <div className="item-stats">
          {def.healHp ? <span className="bonus-chip">+{def.healHp} HP</span> : null}
          {def.restoreMana ? <span className="bonus-chip">+{def.restoreMana} MP</span> : null}
          <span className="bonus-chip">Qty: {entry.qty}</span>
        </div>
      );
    }
    const b = getItemBonusAtUpgrade(def, entry.upgrade);
    return (
      <div className="item-stats">
        {b.atk > 0 && <span className="bonus-chip">+{b.atk} ATK</span>}
        {b.def > 0 && <span className="bonus-chip">+{b.def} DEF</span>}
        {b.maxHp > 0 && <span className="bonus-chip">+{b.maxHp} HP</span>}
        {b.maxMana > 0 && <span className="bonus-chip">+{b.maxMana} MP</span>}
        {b.critPct > 0 && <span className="bonus-chip">+{b.critPct}% CRIT</span>}
      </div>
    );
  };

  return (
    <>
      <div className="pill-tabs">
        {(['all', 'gear', 'potion'] as Filter[]).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`pill-tab ${filter === tab ? 'active' : ''}`}
            onClick={() => setFilter(tab)}
          >
            {tab === 'all' ? 'All Items' : tab === 'gear' ? 'Gear' : 'Potions'}
          </button>
        ))}
      </div>

      <div className="section-heading" style={{ margin: '0 2px' }}>
        <span>Satchel</span>
        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
          {hero.inventory.length} / 50 Slots
        </span>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="card empty-state">
          No items in this category yet. Visit the Forge or conquer quests to gather loot.
        </div>
      ) : (
        <div className="item-list">
          {visibleEntries.map((entry) => {
            const def = ITEMS[entry.itemId];
            if (!def) return null;
            const isEquipped = equippedSet.has(entry.uid);
            const sellVal = Math.round(def.sellPrice * (1 + entry.upgrade * 0.4));

            return (
              <article key={entry.uid} className="item-card">
                <div className="item-card-top">
                  <div>
                    <div className={`item-name rarity-${def.rarity}`}>
                      {def.name}
                      {entry.upgrade > 0 ? ` +${entry.upgrade}` : ''}
                    </div>
                    <div className="item-sub">
                      {def.rarity} {def.kind}
                    </div>
                  </div>
                  {isEquipped && <span className="equipped-pill">Equipped</span>}
                </div>

                <p className="item-desc">{def.description}</p>
                {renderBonusChips(entry)}

                <div className="item-actions">
                  {def.kind === 'potion' ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => onUsePotion(entry.uid)}
                    >
                      Drink
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`btn btn-sm ${isEquipped ? 'btn-secondary' : 'btn-primary'}`}
                      style={{ flex: 1 }}
                      disabled={isEquipped}
                      onClick={() => onEquip(entry.uid)}
                    >
                      {isEquipped ? 'In Use' : 'Equip'}
                    </button>
                  )}

                  {!isEquipped && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onSell(entry.uid)}
                    >
                      <IconCoin size={13} />
                      <span>Sell {sellVal}g</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
};
