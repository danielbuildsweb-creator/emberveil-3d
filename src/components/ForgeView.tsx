import React, { useState } from 'react';
import {
  getItemBonusAtUpgrade,
  getUpgradeCost,
  ITEMS,
  SHOP_ITEM_IDS,
} from '../game/catalog';
import { HeroDocument } from '../game/types';
import { IconCoin, IconFlame } from './Icons';

interface ForgeViewProps {
  hero: HeroDocument;
  onBuyItem: (itemId: string) => void;
  onUpgradeItem: (entryUid: string) => void;
}

export const ForgeView: React.FC<ForgeViewProps> = ({ hero, onBuyItem, onUpgradeItem }) => {
  const [mode, setMode] = useState<'shop' | 'anvil'>('shop');

  const upgradeable = hero.inventory.filter((entry) => {
    const def = ITEMS[entry.itemId];
    return def && def.kind !== 'potion';
  });

  const equippedSet = new Set(
    [hero.equipped.weapon, hero.equipped.armor, hero.equipped.relic].filter(Boolean) as string[]
  );

  return (
    <>
      <section className="banner-compact">
        <img src="/assets/forge_banner.jpg" alt="Emberveil Blacksmith Forge" />
        <div className="region-banner-fade" />
        <div className="banner-compact-text">
          <h2>Hearth &amp; Anvil</h2>
          <p>Trade gold for masterwork arms, elixirs, and tempering.</p>
        </div>
      </section>

      <div className="pill-tabs">
        <button
          type="button"
          className={`pill-tab ${mode === 'shop' ? 'active' : ''}`}
          onClick={() => setMode('shop')}
        >
          Merchant Wares
        </button>
        <button
          type="button"
          className={`pill-tab ${mode === 'anvil' ? 'active' : ''}`}
          onClick={() => setMode('anvil')}
        >
          Temper Gear
        </button>
      </div>

      {mode === 'shop' ? (
        <div className="item-list">
          {SHOP_ITEM_IDS.map((itemId) => {
            const def = ITEMS[itemId];
            if (!def) return null;
            const canAfford = hero.gold >= def.price;

            return (
              <article key={def.id} className="item-card">
                <div className="item-card-top">
                  <div>
                    <div className={`item-name rarity-${def.rarity}`}>{def.name}</div>
                    <div className="item-sub">
                      {def.rarity} {def.kind}
                    </div>
                  </div>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: canAfford ? 'var(--gold-bright)' : 'var(--ember-bright)',
                      fontWeight: 800,
                      fontSize: '13.5px',
                    }}
                  >
                    <IconCoin size={14} /> {def.price}g
                  </span>
                </div>

                <p className="item-desc">{def.description}</p>

                <div className="item-stats">
                  {def.atk ? <span className="bonus-chip">+{def.atk} ATK</span> : null}
                  {def.def ? <span className="bonus-chip">+{def.def} DEF</span> : null}
                  {def.maxHp ? <span className="bonus-chip">+{def.maxHp} HP</span> : null}
                  {def.maxMana ? <span className="bonus-chip">+{def.maxMana} MP</span> : null}
                  {def.critPct ? <span className="bonus-chip">+{def.critPct}% CRIT</span> : null}
                  {def.healHp ? <span className="bonus-chip">+{def.healHp} HP</span> : null}
                  {def.restoreMana ? <span className="bonus-chip">+{def.restoreMana} MP</span> : null}
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-sm btn-block"
                  disabled={!canAfford}
                  onClick={() => onBuyItem(def.id)}
                >
                  {canAfford ? `Buy for ${def.price} Gold` : `Need ${def.price - hero.gold} more Gold`}
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="item-list">
          {upgradeable.length === 0 ? (
            <div className="card empty-state">No weapons, armor, or relics available to temper.</div>
          ) : (
            upgradeable.map((entry) => {
              const def = ITEMS[entry.itemId];
              if (!def) return null;
              const maxed = entry.upgrade >= 5;
              const cost = getUpgradeCost(entry);
              const canAfford = hero.gold >= cost;
              const current = getItemBonusAtUpgrade(def, entry.upgrade);
              const next = getItemBonusAtUpgrade(def, entry.upgrade + 1);
              const isEq = equippedSet.has(entry.uid);

              return (
                <article key={entry.uid} className="item-card">
                  <div className="item-card-top">
                    <div>
                      <div className={`item-name rarity-${def.rarity}`}>
                        {def.name}
                        {entry.upgrade > 0 ? ` +${entry.upgrade}` : ''}
                      </div>
                      <div className="item-sub">
                        {isEq ? 'Equipped · ' : ''}Temper Level {entry.upgrade} / 5
                      </div>
                    </div>
                    {!maxed && (
                      <span style={{ color: 'var(--gold-bright)', fontWeight: 800, fontSize: '13px' }}>
                        {cost}g
                      </span>
                    )}
                  </div>

                  <div className="item-stats">
                    {def.atk ? (
                      <span className="bonus-chip">
                        ATK {current.atk} {!maxed && `→ ${next.atk}`}
                      </span>
                    ) : null}
                    {def.def ? (
                      <span className="bonus-chip">
                        DEF {current.def} {!maxed && `→ ${next.def}`}
                      </span>
                    ) : null}
                    {def.maxHp ? (
                      <span className="bonus-chip">
                        HP {current.maxHp} {!maxed && `→ ${next.maxHp}`}
                      </span>
                    ) : null}
                    {def.critPct ? (
                      <span className="bonus-chip">
                        CRIT {current.critPct}% {!maxed && `→ ${next.critPct}%`}
                      </span>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    className="btn btn-ember btn-sm btn-block"
                    disabled={maxed || !canAfford}
                    onClick={() => onUpgradeItem(entry.uid)}
                  >
                    <IconFlame size={14} />
                    <span>
                      {maxed
                        ? 'Masterwork (+5 Max)'
                        : canAfford
                        ? `Temper to +${entry.upgrade + 1}`
                        : `Need ${cost - hero.gold} more Gold`}
                    </span>
                  </button>
                </article>
              );
            })
          )}
        </div>
      )}
    </>
  );
};
