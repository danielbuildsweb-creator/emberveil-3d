import React from 'react';
import { computeDerivedStats, HERO_CLASSES, ITEMS } from '../game/catalog';
import { CombatState, FloatingText, HeroDocument } from '../game/types';

interface CombatModalProps {
  hero: HeroDocument;
  combat: CombatState;
  floats: FloatingText[];
  enemyShake: boolean;
  heroShake: boolean;
  onBasicAttack: () => void;
  onUseSkill: (skillIndex: number) => void;
  onUseHealthPotion: () => void;
  onUseManaPotion: () => void;
  onFlee: () => void;
  onCloseOutcome: () => void;
}

export const CombatModal: React.FC<CombatModalProps> = ({
  hero,
  combat,
  floats,
  enemyShake,
  heroShake,
  onBasicAttack,
  onUseSkill,
  onUseHealthPotion,
  onUseManaPotion,
  onFlee,
  onCloseOutcome,
}) => {
  const cls = HERO_CLASSES[hero.heroClass];
  const derived = computeDerivedStats(hero);
  const { quest } = combat;
  const nextMove = quest.enemy.moves[combat.enemyMoveIndex % quest.enemy.moves.length];

  const hpPotEntry = hero.inventory.find(
    (e) => ITEMS[e.itemId]?.kind === 'potion' && (ITEMS[e.itemId]?.healHp ?? 0) > 0 && e.qty > 0
  );
  const manaPotEntry = hero.inventory.find(
    (e) => ITEMS[e.itemId]?.kind === 'potion' && (ITEMS[e.itemId]?.restoreMana ?? 0) > 0 && e.qty > 0
  );

  const enemyPct = Math.max(0, Math.min(100, Math.round((combat.enemyHp / combat.enemyMaxHp) * 100)));
  const heroHpPct = Math.max(0, Math.min(100, Math.round((combat.heroHp / derived.maxHp) * 100)));
  const heroMpPct = Math.max(0, Math.min(100, Math.round((combat.heroMana / derived.maxMana) * 100)));

  return (
    <div className="combat-overlay" role="dialog" aria-modal="true" aria-label="Combat Arena">
      <div className="combat-arena">
        <div className="combat-top">
          <div className="combat-stage-label">{quest.name}</div>
          <span className="turn-pill">Turn {combat.turn}</span>
        </div>

        <section className={`enemy-stage ${enemyShake ? 'shake' : ''}`}>
          <img src={quest.enemy.image} alt={quest.enemy.name} className="enemy-art" />
          <div className="enemy-fade" />

          <div className="enemy-intent">
            <span>{nextMove.telegraph}</span>
            <strong style={{ flexShrink: 0 }}>{nextMove.name}</strong>
          </div>

          <div className="float-layer">
            {floats
              .filter((f) => f.target === 'enemy')
              .map((f) => (
                <span key={f.id} className={`floating-num ${f.tone}`}>
                  {f.text}
                </span>
              ))}
          </div>

          <div className="enemy-hud">
            <div className="enemy-name-row">
              <div>
                <h2>{quest.enemy.name}</h2>
                <div style={{ fontSize: '11px', color: '#c8b99c' }}>{quest.enemy.title}</div>
              </div>
              <div className="status-badges">
                {quest.enemy.isBoss && <span className="boss-tag">Boss</span>}
                {combat.enemyBurnTurns > 0 && (
                  <span className="status-pill burn">Burn {combat.enemyBurnTurns}</span>
                )}
              </div>
            </div>

            <div className="bar-group">
              <div className="bar-label-row">
                <span>HP</span>
                <span>
                  {combat.enemyHp} / {combat.enemyMaxHp}
                </span>
              </div>
              <div className="bar-track lg">
                <div className="bar-fill hp" style={{ width: `${enemyPct}%` }} />
              </div>
            </div>
          </div>
        </section>

        <section className="combat-log" aria-live="polite">
          {combat.log.slice(-3).map((line) => (
            <div key={line.id} className={`log-line ${line.tone}`}>
              {line.text}
            </div>
          ))}
        </section>

        <section className={`hero-combat-hud ${heroShake ? 'shake' : ''}`} style={{ position: 'relative' }}>
          <div className="float-layer">
            {floats
              .filter((f) => f.target === 'hero')
              .map((f) => (
                <span key={f.id} className={`floating-num ${f.tone}`}>
                  {f.text}
                </span>
              ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '14px' }}>
              {hero.name} · Lv. {hero.level}
            </strong>
            <div className="status-badges">
              {combat.heroGuardTurns > 0 && (
                <span className="status-pill guard">Guard {combat.heroGuardTurns}</span>
              )}
            </div>
          </div>

          <div className="vital-grid">
            <div className="bar-group">
              <div className="bar-label-row">
                <span>HP</span>
                <span>
                  {combat.heroHp} / {derived.maxHp}
                </span>
              </div>
              <div className="bar-track">
                <div className="bar-fill hp" style={{ width: `${heroHpPct}%` }} />
              </div>
            </div>
            <div className="bar-group">
              <div className="bar-label-row">
                <span>Mana</span>
                <span>
                  {combat.heroMana} / {derived.maxMana}
                </span>
              </div>
              <div className="bar-track">
                <div className="bar-fill mana" style={{ width: `${heroMpPct}%` }} />
              </div>
            </div>
          </div>
        </section>

        <div className="action-deck">
          <button
            id="btn-combat-strike"
            type="button"
            className="action-btn primary"
            disabled={combat.busy || combat.outcome !== 'ongoing'}
            onClick={onBasicAttack}
          >
            <strong>
              <span>Strike</span>
              <span style={{ fontSize: '10px', color: '#ffe5a8' }}>+6 MP</span>
            </strong>
            <span>Reliable weapon blow</span>
          </button>

          {cls.skills.map((skill, idx) => (
            <button
              key={skill.id}
              id={`btn-combat-skill-${idx}`}
              type="button"
              className="action-btn"
              disabled={combat.busy || combat.outcome !== 'ongoing' || combat.heroMana < skill.manaCost}
              onClick={() => onUseSkill(idx)}
            >
              <strong>
                <span>{skill.name}</span>
                <span className="mana-cost">{skill.manaCost} MP</span>
              </strong>
              <span>{skill.description.slice(0, 40)}</span>
            </button>
          ))}

          <button
            id="btn-combat-hp-pot"
            type="button"
            className="action-btn"
            disabled={combat.busy || combat.outcome !== 'ongoing' || !hpPotEntry}
            onClick={onUseHealthPotion}
          >
            <strong>
              <span>Heal Vial</span>
              <span style={{ fontSize: '10px', color: '#8adba0' }}>
                x{hpPotEntry?.qty ?? 0}
              </span>
            </strong>
            <span>
              {hpPotEntry ? ITEMS[hpPotEntry.itemId].name : 'No vials left'}
            </span>
          </button>
        </div>

        <div className="combat-bottom-row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ flex: 1 }}
            disabled={combat.busy || combat.outcome !== 'ongoing' || !manaPotEntry}
            onClick={onUseManaPotion}
          >
            Mana Tonic (x{manaPotEntry?.qty ?? 0})
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={combat.busy || combat.outcome !== 'ongoing'}
            onClick={onFlee}
          >
            Retreat
          </button>
        </div>

        {combat.outcome !== 'ongoing' && (
          <div className="outcome-panel">
            <h2
              className={`outcome-title ${combat.outcome === 'victory' ? 'victory' : 'defeat'}`}
            >
              {combat.outcome === 'victory'
                ? 'VICTORY'
                : combat.outcome === 'fled'
                ? 'RETREATED'
                : 'DEFEATED'}
            </h2>

            {combat.outcome === 'victory' && combat.rewards && (
              <>
                <div className="reward-grid">
                  <div className="reward-box">
                    <span>Experience</span>
                    <strong>+{combat.rewards.xp} XP</strong>
                  </div>
                  <div className="reward-box">
                    <span>Gold Plunder</span>
                    <strong>+{combat.rewards.gold}g</strong>
                  </div>
                </div>

                {combat.rewards.leveledUp && (
                  <div
                    className="loot-reveal"
                    style={{ borderColor: 'var(--gold-bright)' }}
                  >
                    <div className="sanctum-title-tag">Level Up!</div>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', marginTop: '2px' }}>
                      Reached Level {combat.rewards.newLevel}
                    </div>
                    <div style={{ fontSize: '12px', color: '#dfd0b2', marginTop: '3px' }}>
                      +3 Attribute Points awarded · HP &amp; Mana restored
                    </div>
                  </div>
                )}

                {combat.rewards.droppedItem && (
                  <div className="loot-reveal">
                    <div className="item-sub">Spoils Discovered</div>
                    <div
                      className={`rarity-${combat.rewards.droppedItem.rarity}`}
                      style={{ fontFamily: 'var(--font-display)', fontSize: '17px', fontWeight: 700, marginTop: '3px' }}
                    >
                      {combat.rewards.droppedItem.name}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '3px' }}>
                      {combat.rewards.droppedItem.description}
                    </div>
                  </div>
                )}
              </>
            )}

            {combat.outcome === 'defeat' && (
              <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-muted)', maxWidth: '300px' }}>
                You stagger back to the Sanctum campfire. Rest, upgrade your gear, or allocate attributes before trying again.
              </p>
            )}

            <button
              id="btn-combat-continue"
              type="button"
              className="btn btn-primary btn-block"
              onClick={onCloseOutcome}
            >
              Return to Sanctum
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
