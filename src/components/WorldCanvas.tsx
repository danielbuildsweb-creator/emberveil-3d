import React, { useEffect, useRef, useState } from 'react';
import { HERO_CLASSES, ITEMS } from '../game/catalog';
import { HeroDocument, QuestDef } from '../game/types';
import { WorldEngine, WorldSnapshot } from '../game3d/WorldEngine';

interface WorldCanvasProps {
  hero: HeroDocument;
  teleportQuestId: string | null;
  onTeleportHandled: () => void;
  onEnemyDefeated: (quest: QuestDef, heroHp: number, heroMana: number) => void;
  onHeroDefeated: () => void;
  onHeroVitalsSync: (hp: number, mana: number) => void;
  onConsumePotion: (entryUid: string) => { healHp: number; restoreMana: number } | null;
  onStatusToast: (msg: string) => void;
}

const EMPTY_SNAP: WorldSnapshot = {
  heroHp: 100,
  heroMaxHp: 100,
  heroMana: 50,
  heroMaxMana: 50,
  guardActive: false,
  inSanctum: true,
  activeTargetName: null,
  activeTargetHp: 0,
  activeTargetMaxHp: 1,
  activeTargetBoss: false,
  skill1Cooldown: 0,
  skill2Cooldown: 0,
  dodgeCooldown: 0,
  floats: [],
  enemyBars: [],
  minimapEntities: [],
  heroYaw: 0,
};

export const WorldCanvas: React.FC<WorldCanvasProps> = ({
  hero,
  teleportQuestId,
  onTeleportHandled,
  onEnemyDefeated,
  onHeroDefeated,
  onHeroVitalsSync,
  onConsumePotion,
  onStatusToast,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const [snap, setSnap] = useState<WorldSnapshot>(EMPTY_SNAP);

  // Latest callbacks ref so WorldEngine doesn't recreate on state updates
  const cbRef = useRef({
    onEnemyDefeated,
    onHeroDefeated,
    onHeroVitalsSync,
    onStatusToast,
  });
  cbRef.current = {
    onEnemyDefeated,
    onHeroDefeated,
    onHeroVitalsSync,
    onStatusToast,
  };

  // Virtual thumbstick state
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickTouchId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });

  // Camera orbit swipe tracking
  const orbitTouchId = useRef<number | null>(null);
  const orbitLastX = useRef<number>(0);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new WorldEngine(el, hero, {
      onEnemyDefeated: (q, hp, mp) => cbRef.current.onEnemyDefeated(q, hp, mp),
      onHeroDefeated: () => cbRef.current.onHeroDefeated(),
      onHeroVitalsSync: (hp, mp) => cbRef.current.onHeroVitalsSync(hp, mp),
      onSnapshot: (s) => setSnap(s),
      onStatusToast: (msg) => cbRef.current.onStatusToast(msg),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Mount 3D engine once per hero account session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hero.ownerId]);

  useEffect(() => {
    engineRef.current?.updateHeroData(hero);
  }, [hero]);

  useEffect(() => {
    if (!teleportQuestId || !engineRef.current) return;
    if (teleportQuestId === '__SANCTUM__') {
      engineRef.current.teleportToSanctum();
    } else {
      engineRef.current.teleportNearQuest(teleportQuestId);
    }
    onTeleportHandled();
  }, [teleportQuestId, onTeleportHandled]);

  const cls = HERO_CLASSES[hero.heroClass];
  const hpPot = hero.inventory.find(
    (e) => ITEMS[e.itemId]?.kind === 'potion' && (ITEMS[e.itemId]?.healHp ?? 0) > 0 && e.qty > 0
  );

  // --- Joystick handlers ---
  const updateStick = (clientX: number, clientY: number) => {
    const base = stickRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    engineRef.current?.setJoystick(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    stickTouchId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    engineRef.current?.setJoystick(0, 0);
  };

  const handleStickStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    if (!t) return;
    stickTouchId.current = t.identifier;
    updateStick(t.clientX, t.clientY);
  };

  const handleStickMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === stickTouchId.current) {
        updateStick(t.clientX, t.clientY);
        return;
      }
    }
  };

  const handleStickEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === stickTouchId.current) {
        resetStick();
        return;
      }
    }
  };

  // Mouse drag joystick fallback for desktop testing
  const stickMouseActive = useRef(false);
  const handleStickMouseDown = (e: React.MouseEvent) => {
    stickMouseActive.current = true;
    updateStick(e.clientX, e.clientY);
    const onMove = (ev: MouseEvent) => {
      if (stickMouseActive.current) updateStick(ev.clientX, ev.clientY);
    };
    const onUp = () => {
      stickMouseActive.current = false;
      resetStick();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Orbit swipe on canvas background
  const handleOrbitStart = (e: React.TouchEvent) => {
    if (e.target !== mountRef.current?.querySelector('canvas')) return;
    const t = e.changedTouches[0];
    if (!t) return;
    orbitTouchId.current = t.identifier;
    orbitLastX.current = t.clientX;
  };
  const handleOrbitMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === orbitTouchId.current) {
        const dx = t.clientX - orbitLastX.current;
        orbitLastX.current = t.clientX;
        engineRef.current?.rotateCamera(dx);
        return;
      }
    }
  };
  const handleOrbitEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === orbitTouchId.current) {
        orbitTouchId.current = null;
        return;
      }
    }
  };

  const handleOrbitMouseDown = (e: React.MouseEvent) => {
    if (e.target !== mountRef.current?.querySelector('canvas')) return;
    let lastX = e.clientX;
    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - lastX;
      lastX = ev.clientX;
      engineRef.current?.rotateCamera(dx);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleDrinkPotion = () => {
    if (!hpPot) {
      onStatusToast('No healing vials left — buy more at the Forge!');
      return;
    }
    const res = onConsumePotion(hpPot.uid);
    if (res) {
      engineRef.current?.applyPotion(res.healHp, res.restoreMana);
    }
  };

  const heroHpPct = Math.max(0, Math.min(100, (snap.heroHp / Math.max(1, snap.heroMaxHp)) * 100));
  const heroMpPct = Math.max(0, Math.min(100, (snap.heroMana / Math.max(1, snap.heroMaxMana)) * 100));
  const targetPct = Math.max(0, Math.min(100, (snap.activeTargetHp / Math.max(1, snap.activeTargetMaxHp)) * 100));

  return (
    <div
      className="world-3d-shell"
      onTouchStart={handleOrbitStart}
      onTouchMove={handleOrbitMove}
      onTouchEnd={handleOrbitEnd}
      onMouseDown={handleOrbitMouseDown}
    >
      <div ref={mountRef} className="world-canvas-mount" />

      {/* Projected Enemy HP Bars */}
      <div className="world-overlay-layer" aria-hidden="true">
        {snap.enemyBars.map((eb) =>
          eb.visible ? (
            <div
              key={eb.id}
              className={`enemy-world-bar ${eb.isBoss ? 'boss' : ''}`}
              style={{ left: `${eb.x}%`, top: `${eb.y}%` }}
            >
              <div className="enemy-world-name">{eb.name}</div>
              <div className="enemy-world-track">
                <div
                  className="enemy-world-fill"
                  style={{ width: `${Math.max(0, Math.min(100, (eb.hp / eb.maxHp) * 100))}%` }}
                />
              </div>
            </div>
          ) : null
        )}

        {/* Projected Floating Damage / Heal Numbers */}
        {snap.floats.map((f) => (
          <div
            key={f.id}
            className={`float-3d ${f.tone}`}
            style={{ left: `${f.x}%`, top: `${f.y}%` }}
          >
            {f.text}
          </div>
        ))}
      </div>

      {/* Top Target / Boss HP Bar */}
      {snap.activeTargetName && (
        <div className={`target-hud ${snap.activeTargetBoss ? 'boss' : ''}`}>
          <div className="target-hud-top">
            <span>{snap.activeTargetName}</span>
            <span>
              {snap.activeTargetHp} / {snap.activeTargetMaxHp}
            </span>
          </div>
          <div className="bar-track">
            <div className="bar-fill hp" style={{ width: `${targetPct}%` }} />
          </div>
        </div>
      )}

      {/* Top-Left Compact Vitals + Sanctum Indicator */}
      <div className="world-vitals-hud">
        <div className="world-mini-bar">
          <div className="world-mini-fill hp" style={{ width: `${heroHpPct}%` }} />
          <span>{snap.heroHp}/{snap.heroMaxHp}</span>
        </div>
        <div className="world-mini-bar">
          <div className="world-mini-fill mana" style={{ width: `${heroMpPct}%` }} />
          <span>{snap.heroMana}/{snap.heroMaxMana}</span>
        </div>
        {snap.inSanctum && <span className="sanctum-heal-badge">Sanctum Healing</span>}
        {snap.guardActive && <span className="sanctum-heal-badge guard">Aegis Guard</span>}
      </div>

      {/* Top-Right Compact Radar Minimap */}
      <button
        type="button"
        className="world-minimap"
        onClick={() => engineRef.current?.teleportToSanctum()}
        title="Tap to recall to Sanctum Hearth"
        aria-label="Recall to Sanctum"
      >
        {snap.minimapEntities.map((ent, idx) => {
          const left = 50 + (ent.x / 34) * 44;
          const top = 50 + (ent.z / 34) * 44;
          return (
            <span
              key={idx}
              className={`minimap-dot ${ent.kind}`}
              style={{ left: `${left}%`, top: `${top}%` }}
            />
          );
        })}
        <span className="minimap-label">Hearth</span>
      </button>

      {/* Bottom-Left Virtual Thumbstick */}
      <div
        ref={stickRef}
        className="joystick-base"
        onTouchStart={handleStickStart}
        onTouchMove={handleStickMove}
        onTouchEnd={handleStickEnd}
        onTouchCancel={resetStick}
        onMouseDown={handleStickMouseDown}
        aria-label="Move Joystick"
      >
        <div
          className="joystick-knob"
          style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
        />
      </div>

      {/* Bottom-Right Action Fighting Cluster */}
      <div className="action-cluster">
        <button
          id="btn-3d-potion"
          type="button"
          className="act-btn small heal"
          onClick={handleDrinkPotion}
          aria-label="Drink Health Vial"
        >
          <span>HP</span>
          <small>x{hpPot?.qty ?? 0}</small>
        </button>

        <button
          id="btn-3d-dodge"
          type="button"
          className="act-btn small dodge"
          disabled={snap.dodgeCooldown > 0}
          onClick={() => engineRef.current?.triggerDodge()}
          aria-label="Dodge Roll"
        >
          <span>{snap.dodgeCooldown > 0 ? snap.dodgeCooldown.toFixed(1) : 'Roll'}</span>
        </button>

        <button
          id="btn-3d-skill-0"
          type="button"
          className="act-btn skill s1"
          disabled={snap.skill1Cooldown > 0}
          onClick={() => engineRef.current?.triggerSkill(0)}
          aria-label={cls.skills[0].name}
        >
          <span>{snap.skill1Cooldown > 0 ? `${snap.skill1Cooldown.toFixed(1)}s` : cls.skills[0].name.split(' ')[0]}</span>
          <small>{cls.skills[0].manaCost} MP</small>
        </button>

        <button
          id="btn-3d-skill-1"
          type="button"
          className="act-btn skill s2"
          disabled={snap.skill2Cooldown > 0}
          onClick={() => engineRef.current?.triggerSkill(1)}
          aria-label={cls.skills[1].name}
        >
          <span>{snap.skill2Cooldown > 0 ? `${snap.skill2Cooldown.toFixed(1)}s` : cls.skills[1].name.split(' ')[0]}</span>
          <small>{cls.skills[1].manaCost} MP</small>
        </button>

        <button
          id="btn-3d-attack"
          type="button"
          className="act-btn attack"
          onClick={() => engineRef.current?.triggerBasicAttack()}
          aria-label="Strike Attack"
        >
          <span>STRIKE</span>
          <small>Combo</small>
        </button>
      </div>

      {/* Subtle desktop key hint */}
      <div className="world-hint">Drag sky to orbit · WASD move · Space strike · 1/2 skills · Shift roll</div>
    </div>
  );
};
