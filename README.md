# Emberveil 3D

A mobile-first **3D dark-fantasy action RPG** built with **React**, **TypeScript**, **Three.js**, **Blender 4.0** procedural `.glb` assets, **Firebase Auth (Google Sign-In)**, **Firestore Enterprise**, and **Google Cloud Run**.

**Live Demo:** https://emberveil-rpg-454529320897.europe-west3.run.app

## Features

- **Account Creation & Cloud Saves:** Required Google Sign-In via Firebase Auth with persistent hero profiles (`heroes/{uid}`) and a PII-free global **Hall of Legends** leaderboard (`leaderboard/{uid}`).
- **3 Playable Hero Classes:**
  - **Iron Warden** — Vanguard knight with greatsword, heater shield, *Sunder Cleave*, and *Aegis Oath*.
  - **Ember Arcanist** — Pyre spellcaster with lantern staff, homing ember bolts, *Cinder Lance*, and *Lantern Mend*.
  - **Nightblade** — Shadow duelist with twin curved daggers, *Twin Fang* dash-crit, and *Veil Step*.
- **11 Blender-Crafted `.glb` 3D Assets** (`tools/build_3d_assets.py` → `public/models/`):
  - All 3 heroes, 5 enemies/bosses (**Ash-Cave Marauder**, **Ashen Wolf Stalker**, **Ironbound Wraith**, **Vault Sentinel**, **Vaelkor, Ember Drake**), and 3 environment props (**Charred Pine**, **Ruined Archway**, **Sanctum Wayshrine**).
- **Real-Time 3D Open-World Combat:**
  - Seamless dark-fantasy island spanning **Ember Sanctum** (auto-heals near the hearth), **Ashen Woods**, flooded **Sunken Vault**, and **Ember Citadel**.
  - 3-hit melee combo / ranged bolts, slash arc VFX, hit-stop impact frames, knockback, dodge roll with i-frames, glowing red enemy telegraph rings, radar minimap, and floating damage numbers.
- **Progression, Gear & Forge:** XP/leveling, attribute point allocation (`STR`, `INT`, `AGI`, `VIT`), quests, inventory, potion crafting/shop, and **+5 gear tempering**.
- **Mobile & Desktop Controls:** Virtual thumbstick + drag-to-orbit camera + action button cluster on mobile; `WASD`/Arrows, `Space`/`J` (strike), `1`/`2` (skills), `Shift` (dodge) on desktop.

## Project Structure

```
src/
  App.tsx                  # Auth gate, hero creation, cloud saves, tab routing
  firebase.ts              # Firebase Auth & Firestore Enterprise setup
  components/              # WorldCanvas (3D HUD), AuthGate, HeroCreator, Sanctum, Quests, Bag, Forge, Legends
  game/                    # Catalog, RPG formulas, types, atomic Firestore writeBatch service
  game3d/WorldEngine.ts    # Three.js open-world engine, AI telegraphs, VFX, procedural rig animations
public/
  models/                  # 11 Blender-exported PBR .glb 3D models (936 KB)
  assets/                  # 13 dark-fantasy UI & portrait illustrations
tools/
  build_3d_assets.py       # Headless Blender 4.0+ Python generator for all .glb assets
firestore.rules            # Least-privilege Firestore security rules (audited 4/5)
firebase-blueprint.json    # Data model schema
server.js                  # Express production SPA server for Cloud Run
```

## Local Development

```bash
npm install   # or bun install
npm run dev
```

To rebuild all `.glb` 3D assets from scratch with Blender 4.0+:

```bash
blender --background --python tools/build_3d_assets.py
```

## Production Build & Server

```bash
npm run build
npm start
```

## Android APK (Capacitor + GitHub Actions)

Every push to `main` (or manual run from the **Actions** tab on GitHub) automatically builds an installable Android APK (`Emberveil-3D.apk`) via [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml).

To download on your phone:
1. Open the repo's **Actions** tab on GitHub and tap the latest **Build Android APK** run.
2. Under **Artifacts**, download **`Emberveil-3D-APK`**, unzip it, and install `Emberveil-3D.apk`.
3. To enable native Google Sign-In in the installed APK, copy the **SHA-1** fingerprint printed in the workflow run summary and add it in **Firebase Console → Project Settings → Your apps → Android (`com.emberveil.rpg`) → Add fingerprint**.

> **Note:** Configure `firebase-applet-config.json` and deploy `firestore.rules` to your own Firebase project if self-hosting. Remember to authorize your hosting domain under Firebase Authentication authorized domains.
