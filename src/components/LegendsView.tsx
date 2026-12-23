import React from 'react';
import { HERO_CLASSES } from '../game/catalog';
import { LeaderboardEntry } from '../game/types';
import { IconCrown } from './Icons';

interface LegendsViewProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  myUid: string;
  onRefresh: () => void;
}

export const LegendsView: React.FC<LegendsViewProps> = ({
  entries,
  loading,
  myUid,
  onRefresh,
}) => {
  return (
    <>
      <section className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: 'var(--gold-bright)' }}>
            <IconCrown size={18} />
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '18px' }}>
              Hall of Legends
            </h2>
          </div>
          <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
            Top adventurers across Emberveil ranked by combat power.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onRefresh}
          disabled={loading}
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </section>

      {loading && entries.length === 0 ? (
        <div className="card empty-state">Gathering legends from the chronicles...</div>
      ) : entries.length === 0 ? (
        <div className="card empty-state">No heroes have etched their names into the hall yet.</div>
      ) : (
        <div className="item-list">
          {entries.map((entry, idx) => {
            const rank = idx + 1;
            const cls = HERO_CLASSES[entry.heroClass] ?? HERO_CLASSES.warden;
            const isMe = entry.ownerId === myUid;
            return (
              <article key={entry.ownerId} className={`leader-row ${isMe ? 'me' : ''}`}>
                <div
                  className={`rank-num ${rank === 1 ? 'top1' : rank === 2 ? 'top2' : rank === 3 ? 'top3' : ''}`}
                >
                  {rank}
                </div>
                <img src={cls.portrait} alt={cls.name} className="leader-avatar" />
                <div className="leader-info">
                  <div className="leader-name">
                    {entry.name} {isMe ? '(You)' : ''}
                  </div>
                  <div className="leader-sub">
                    Lv. {entry.level} {cls.name} · {entry.title} · {entry.battlesWon} wins
                  </div>
                </div>
                <div className="leader-power">
                  <strong>{entry.power}</strong>
                  <span>Power</span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
};
