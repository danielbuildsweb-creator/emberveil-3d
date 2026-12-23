import React, { useState } from 'react';
import { HERO_CLASSES } from '../game/catalog';
import { HeroClassId } from '../game/types';
import { IconFlame } from './Icons';

interface HeroCreatorProps {
  suggestedName: string;
  submitting: boolean;
  onCreate: (name: string, heroClass: HeroClassId) => void;
  onSignOut: () => void;
}

const CLASS_ORDER: HeroClassId[] = ['warden', 'arcanist', 'nightblade'];

export const HeroCreator: React.FC<HeroCreatorProps> = ({
  suggestedName,
  submitting,
  onCreate,
  onSignOut,
}) => {
  const [selected, setSelected] = useState<HeroClassId>('warden');
  const [name, setName] = useState(() =>
    suggestedName.replace(/[^a-zA-Z0-9 '._-]/g, '').trim().slice(0, 18) || 'Alden'
  );
  const [validation, setValidation] = useState<string | null>(null);

  const cls = HERO_CLASSES[selected];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      setValidation('Choose a hero name of at least 2 characters.');
      return;
    }
    if (!/^[a-zA-Z0-9 '._-]+$/.test(cleaned)) {
      setValidation('Use letters, numbers, spaces, apostrophes, dots, or hyphens.');
      return;
    }
    setValidation(null);
    onCreate(cleaned.slice(0, 24), selected);
  };

  return (
    <main className="creator-screen">
      <div className="creator-header">
        <div className="auth-kicker">New Account</div>
        <h1>Forge Your Hero</h1>
        <p>Select your calling and engrave a name worthy of the Citadel.</p>
      </div>

      <div className="class-grid" role="radiogroup" aria-label="Hero Class">
        {CLASS_ORDER.map((cid) => {
          const def = HERO_CLASSES[cid];
          const isSelected = cid === selected;
          return (
            <button
              key={cid}
              id={`select-class-${cid}`}
              type="button"
              className={`class-card ${isSelected ? 'selected' : ''}`}
              onClick={() => setSelected(cid)}
              aria-pressed={isSelected}
            >
              <img src={def.portrait} alt={def.name} />
              <div className="class-card-label">{def.name}</div>
            </button>
          );
        })}
      </div>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <div className="sanctum-title-tag">{cls.archetype}</div>
          <h2 style={{ margin: '2px 0 4px', fontFamily: 'var(--font-display)', fontSize: '20px' }}>
            {cls.name}
          </h2>
          <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.45 }}>
            {cls.tagline}
          </p>
        </div>

        <div className="stat-preview-grid">
          <div className="stat-chip">
            <div className="stat-chip-label">STR</div>
            <div className="stat-chip-val">{cls.baseStats.str}</div>
          </div>
          <div className="stat-chip">
            <div className="stat-chip-label">INT</div>
            <div className="stat-chip-val">{cls.baseStats.int}</div>
          </div>
          <div className="stat-chip">
            <div className="stat-chip-label">AGI</div>
            <div className="stat-chip-val">{cls.baseStats.agi}</div>
          </div>
          <div className="stat-chip">
            <div className="stat-chip-label">VIT</div>
            <div className="stat-chip-val">{cls.baseStats.vit}</div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
          <div className="section-heading" style={{ marginBottom: '2px' }}>Signature Skills</div>
          {cls.skills.map((sk) => (
            <div
              key={sk.id}
              style={{
                padding: '9px 10px',
                borderRadius: '10px',
                background: 'rgba(0,0,0,0.3)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', fontWeight: 700 }}>
                <span>{sk.name}</span>
                <span className="mana-cost">{sk.manaCost} MP</span>
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                {sk.description}
              </div>
            </div>
          ))}
        </div>
      </section>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span className="section-heading" style={{ margin: 0 }}>Hero Name</span>
          <input
            id="input-hero-name"
            type="text"
            className="text-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={24}
            placeholder="e.g. Ser Kaelen"
            autoComplete="off"
          />
        </label>

        {validation && (
          <div className="auth-error" role="alert">
            {validation}
          </div>
        )}

        <button
          id="btn-forge-hero"
          type="submit"
          className="btn btn-primary btn-block"
          disabled={submitting}
          style={{ padding: '14px' }}
        >
          <IconFlame size={18} />
          <span>{submitting ? 'Forging Hero...' : 'Begin Adventure'}</span>
        </button>

        <button type="button" className="btn btn-ghost btn-sm" onClick={onSignOut}>
          Use a different Google account
        </button>
      </form>
    </main>
  );
};
