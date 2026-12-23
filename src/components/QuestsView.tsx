import React from 'react';
import { QUESTS, REGIONS } from '../game/catalog';
import { HeroDocument } from '../game/types';
import { IconBolt, IconCoin, IconSwords } from './Icons';

interface QuestsViewProps {
  hero: HeroDocument;
  onStartQuest: (questId: string) => void;
}

export const QuestsView: React.FC<QuestsViewProps> = ({ hero, onStartQuest }) => {
  return (
    <>
      <div className="section-heading" style={{ margin: '2px 2px 0' }}>
        <span>Realm Expeditions</span>
        <span style={{ color: '#93d4e6', fontSize: '11px' }}>
          {hero.energy} / {hero.maxEnergy} Energy
        </span>
      </div>

      {REGIONS.map((region) => {
        const regionQuests = QUESTS.filter((q) => q.regionId === region.id);
        return (
          <section key={region.id} className="region-card">
            <div className="region-banner">
              <img src={region.banner} alt={region.name} />
              <div className="region-banner-fade" />
              <div className="region-banner-text">
                <div>
                  <h2>{region.name}</h2>
                  <p>{region.subtitle}</p>
                </div>
                <span className="region-lvl-tag">{region.levelRange}</span>
              </div>
            </div>

            <div className="quest-list">
              {regionQuests.map((quest) => {
                const unlocked =
                  !quest.requiresQuestId || hero.completedQuests.includes(quest.requiresQuestId);
                const cleared = hero.completedQuests.includes(quest.id);
                const canAfford = hero.energy >= quest.energyCost;

                return (
                  <div
                    key={quest.id}
                    className={`quest-row ${!unlocked ? 'locked' : ''}`}
                  >
                    <img
                      src={quest.enemy.image}
                      alt={quest.enemy.name}
                      className="quest-thumb"
                    />
                    <div className="quest-body">
                      <div className="quest-title-line">
                        <span className="quest-name">{quest.name}</span>
                        {quest.enemy.isBoss && <span className="boss-tag">Boss</span>}
                        {cleared && <span className="cleared-tag">Cleared</span>}
                      </div>
                      <p className="quest-summary">{quest.summary}</p>
                      <div className="quest-meta">
                        <span>Lv. {quest.recommendedLevel}+</span>
                        <span>{quest.xpReward} XP</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: 'var(--gold-bright)' }}>
                          <IconCoin size={12} /> {quest.goldMin}–{quest.goldMax}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', color: '#93d4e6' }}>
                          <IconBolt size={12} /> {quest.energyCost}
                        </span>
                      </div>
                    </div>
                    <button
                      id={`btn-quest-${quest.id}`}
                      type="button"
                      className={`btn btn-sm ${quest.enemy.isBoss ? 'btn-ember' : 'btn-primary'}`}
                      disabled={!unlocked || !canAfford}
                      onClick={() => onStartQuest(quest.id)}
                      style={{ flexShrink: 0 }}
                    >
                      <IconSwords size={14} />
                      <span>{!unlocked ? 'Locked' : !canAfford ? 'Rest' : 'Fight'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
};
