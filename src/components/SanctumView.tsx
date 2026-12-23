import React from 'react';
import {
  computeDerivedStats,
  getHeroTitle,
  HERO_CLASSES,
  ITEMS,
  QUESTS,
  xpForLevel,
} from '../game/catalog';
import { ActiveTab, HeroDocument, HeroStats } from '../game/types';
import { IconFlame, IconSpark, IconSwords } from './Icons';

interface SanctumViewProps {
  hero: HeroDocument;
  onSpendStat: (stat: keyof HeroStats) => void;
  onRestAtHearth: () => void;
  onNavigate: (tab: ActiveTab) => void;
  onStartQuest: (questId: string) => void;
  onResetHero: () => void;
}

const STAT_META: { key: keyof HeroStats; label: string; desc: string }[] = [
  { key: 'str', label: 'Strength', desc: 'Boosts attack power and light armor resilience' },
  { key: 'int', label: 'Intellect', desc: 'Expands mana pool and empowers arcane strikes' },
  { key: 'agi', label: 'Agility', desc: 'Raises critical strike rate and swift slashes' },
  { key: 'vit', label: 'Vitality', desc: 'Increases maximum HP and physical defense' },
];

export const SanctumView: React.FC<SanctumViewProps> = ({
  hero,
  onSpendStat,
  onRestAtHearth,
  onNavigate,
  onStartQuest,
  onResetHero,
}) => {
  const cls = HERO_CLASSES[hero.heroClass];
  const derived = computeDerivedStats(hero);
  const nextXp = xpForLevel(hero.level);
  const title = getHeroTitle(hero);

  const needsRest = hero.hp < derived.maxHp || hero.mana < derived.maxMana;
  const nextQuest =
    QUESTS.find((q) => !hero.completedQuests.includes(q.id)) ?? QUESTS[QUESTS.length - 1];

  const getEquippedLabel = (slot: 'weapon' | 'armor' | 'relic') => {
    const uid = hero.equipped[slot];
    if (!uid) return { name: 'Empty', rarity: 'common', upgrade: 0 };
    const entry = hero.inventory.find((i) => i.uid === uid);
    if (!entry) return { name: 'Empty', rarity: 'common', upgrade: 0 };
    const def = ITEMS[entry.itemId];
    return {
      name: def?.name ?? 'Unknown',
      rarity: def?.rarity ?? 'common',
      upgrade: entry.upgrade,
    };
  };

  return (
    <>
      <section className="sanctum-banner">
        <img src="/assets/sanctum_campfire.jpg" alt="Sanctum Campfire" className="sanctum-banner-bg" />
        <div className="sanctum-banner-fade" />
        <div className="sanctum-hero-row">
          <img src={cls.portrait} alt={cls.name} className="sanctum-portrait" />
          <div className="sanctum-info">
            <div className="sanctum-title-tag">{title}</div>
            <h1 className="sanctum-name">{hero.name}</h1>
            <div className="sanctum-power">
              <IconSpark size={13} />
              <span>
                Lv. {hero.level} {cls.name} · Power {derived.power}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div className="vital-grid">
          <div className="bar-group">
            <div className="bar-label-row">
              <span>HP</span>
              <span>
                {hero.hp} / {derived.maxHp}
              </span>
            </div>
            <div className="bar-track">
              <div
                className="bar-fill hp"
                style={{ width: `${Math.min(100, Math.round((hero.hp / derived.maxHp) * 100))}%` }}
              />
            </div>
          </div>

          <div className="bar-group">
            <div className="bar-label-row">
              <span>Mana</span>
              <span>
                {hero.mana} / {derived.maxMana}
              </span>
            </div>
            <div className="bar-track">
              <div
                className="bar-fill mana"
                style={{ width: `${Math.min(100, Math.round((hero.mana / derived.maxMana) * 100))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="bar-group">
          <div className="bar-label-row">
            <span>Experience (Lv. {hero.level} → {hero.level + 1})</span>
            <span>
              {hero.xp} / {nextXp}
            </span>
          </div>
          <div className="bar-track">
            <div
              className="bar-fill xp"
              style={{ width: `${Math.min(100, Math.round((hero.xp / nextXp) * 100))}%` }}
            />
          </div>
        </div>

        <div className="derived-row">
          <div className="derived-box">
            <span>ATK</span>
            <strong>{derived.atk}</strong>
          </div>
          <div className="derived-box">
            <span>DEF</span>
            <strong>{derived.def}</strong>
          </div>
          <div className="derived-box">
            <span>CRIT</span>
            <strong>{derived.critChance}%</strong>
          </div>
          <div className="derived-box">
            <span>WINS</span>
            <strong>{hero.battlesWon}</strong>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: needsRest ? '1fr 1.25fr' : '1fr', gap: '8px', marginTop: '4px' }}>
          {needsRest && (
            <button
              id="btn-rest-hearth"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onRestAtHearth}
            >
              <IconFlame size={15} />
              <span>Rest (Full HP/MP)</span>
            </button>
          )}
          <button
            id="btn-quick-quest"
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onStartQuest(nextQuest.id)}
            disabled={hero.energy < nextQuest.energyCost}
          >
            <IconSwords size={15} />
            <span>Hunt: {nextQuest.name}</span>
          </button>
        </div>
      </section>

      <section className="card">
        <div className="section-heading">
          <span>Equipped Gear</span>
          <button
            type="button"
            style={{ fontSize: '11px', color: 'var(--gold-bright)', fontWeight: 700 }}
            onClick={() => onNavigate('bag')}
          >
            Open Bag →
          </button>
        </div>
        <div className="gear-strip">
          {(['weapon', 'armor', 'relic'] as const).map((slot) => {
            const info = getEquippedLabel(slot);
            return (
              <button
                key={slot}
                type="button"
                className="gear-slot"
                onClick={() => onNavigate('bag')}
              >
                <div className="gear-slot-type">{slot}</div>
                <div className={`gear-slot-name rarity-${info.rarity}`}>
                  {info.name}
                  {info.upgrade > 0 ? ` +${info.upgrade}` : ''}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card">
        <div className="section-heading">
          <span>Attributes</span>
          {hero.statPoints > 0 && (
            <span style={{ color: 'var(--gold-bright)', fontSize: '11px' }}>
              {hero.statPoints} Point{hero.statPoints > 1 ? 's' : ''} Available
            </span>
          )}
        </div>
        <div>
          {STAT_META.map((s) => (
            <div key={s.key} className="stat-row">
              <div className="stat-row-info">
                <strong>{s.label}</strong>
                <small>{s.desc}</small>
              </div>
              <div className="stat-row-right">
                <span className="stat-val">{hero.stats[s.key]}</span>
                {hero.statPoints > 0 && (
                  <button
                    id={`btn-stat-${s.key}`}
                    type="button"
                    className="stat-plus-btn"
                    onClick={() => onSpendStat(s.key)}
                    aria-label={`Increase ${s.label}`}
                  >
                    +
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="footer-account-actions">
        <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
          {hero.completedQuests.length} / {QUESTS.length} quests conquered
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ color: '#c48675' }}
          onClick={onResetHero}
        >
          Reforge New Hero
        </button>
      </div>
    </>
  );
};
