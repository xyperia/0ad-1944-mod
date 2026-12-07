# 0 A.D. 1944: WWII Faction Mods for 0 A.D. 0.28.0

Three World War II faction mods for **0 A.D. Alpha 28 (0.28.0)**:

| Folder | Mod | Civ code | Faction |
|---|---|---|---|
| [`ww2_usa/`](ww2_usa) | WWII: US Army 1944 | `usa` | United States Army, 1944 |
| [`ww2_wehrmacht/`](ww2_wehrmacht) | WWII: Wehrmacht 1944 | `wehrmacht` | German Army (Heer) and Navy (Kriegsmarine), 1944 |
| [`ww2_nippon/`](ww2_nippon) | WWII: Imperial Japan 1944 | `nippon` | Imperial Japanese Army, Navy and Army Air Force, 1944 (Airstrip with Bomb mission and Gun support) |

All three share the `ww2` culture and include skeletal animations, bullet tracers, ballistic damage, NCO squad auras, motorised armour, towed guns, naval units and Petra AI support. Each mod works on its own, and any of them can be enabled together so the factions can fight each other.

---

## Damage model

- **Pierce:** small arms, rifles and machine guns. Deadly against infantry, weak against concrete and armour.
- **Crush:** high explosive and anti-tank shells, rockets and artillery. Strong against fortifications and armour.
- **Hack:** unused.

---

## 🇺🇸 US Army 1944 (`ww2_usa`)

**Playstyle:** high firepower with the semi-automatic M1 Garand, a mechanised armour doctrine and NCO squad leadership.

### Infantry
- **Combat Engineer:** worker; builds, gathers and repairs tanks. Colt .45 sidearm.
- **M1 Garand Rifleman** (Basic / Advanced / Elite): frontline citizen-soldier.
- **Submachine Gunner** (M1A1 Thompson): close-range burst fire.
- **Medium Machine Gunner** (Browning M1919A4): long-range suppressive fire.
- **BAR Gunner** (M1918A2): mobile squad automatic rifle.
- **Sniper** (Springfield M1903A4): extreme range; targets officers.
- **Bazooka Team** (M9A1): anti-tank with splash.
- **Mortar Team** (M1 81mm): indirect fire.
- **Flamethrower** (M2): close-range bunker clearing.
- **Paramedic:** heals nearby infantry.

### Leadership and auras
- **Corporal:** Fire Discipline, +15% attack speed to infantry within 15 m.
- **Sergeant:** Marksmanship & Advance, -20% bullet spread and +10% speed within 25 m.
- **Lieutenant:** Tactical Coordination, +1 pierce armour and +15% vision within 40 m.
- **General George S. Patton** (hero): +10% damage and speed to allies within 60 m, -10% production time globally.

### Vehicles and guns
M4A4 Sherman, M5 Stuart, M24 Chaffee, M10 Wolverine, M36 Jackson, M8 Greyhound, M3A1 Halftrack (carries 10, .50 cal), M7 Priest, GMC CCKW truck (trader), towed M5 3-inch anti-tank gun and M2 105mm howitzer (both packable).

### Navy
Landing Craft Infantry, Destroyer (sub chaser), Fletcher class destroyer.

### Structures
Headquarters, Squad Tent, Supply Depot, Mess & Farm Depot, Farmland, Infantry Barracks, Tank Depot, Ordnance Workshop, MG Pillbox, Wooden Watchtower, Observation Post, Field Hospital, Command Bunker, Rail Depot, Naval Base, Sandbag Defense Line (wall set).

---

## 🇩🇪 Wehrmacht 1944 (`ww2_wehrmacht`)

**Playstyle:** disciplined grenadier squads with the belt-fed MG 42, heavy armour (Panther, Tiger, Tiger II), assault guns and tank destroyers, Nebelwerfer rocket batteries and a small coastal navy. Voice language: German.

### Infantry
Pionier (worker), Grenadier (Kar 98k, three ranks), MP 40 Schütze, MG 42 Schütze, Panzerfaust-Grenadier, Panzerschreck-Trupp, Scharfschütze, GrW 34 mortar, Flammenwerfer-Pionier, Sanitäter.

### Leadership
Unteroffizier, Feldwebel, Leutnant, Funker (radio observer), and **Generalfeldmarschall Erwin Rommel** (hero): +10% damage and speed within 60 m, -15% tank production time.

### Vehicles and guns
Panzer III L, Panzer IV H, Panther G, Tiger I (limit 4), Tiger II (limit 2), StuG III, Marder III, Jagdpanther, Sd.Kfz. 234/2 Puma, Sd.Kfz. 251, Wespe, Panzerbesatzung crews. PaK 40, leFH 18 and Nebelwerfer 41 (all packable). Opel Blitz (trader).

### Kriegsmarine
Marinefährprahm (landing barge), MAL gun carrier (10.5 cm / Flakvierling), Torpedoboot T196 (shell salvo called in by a Funker), Schnellboot.

### Structures
Hauptquartier, Unterstand, Versorgungsbunker, Feldküche, Kaserne, Panzerhof, Geschützhof, MG-Bunker, Beobachtungsturm, Feldlazarett, Gefechtsstand, Güterbahnhof, Marinestützpunkt, sandbag wall set.

### Symbol policy
Recognition marks are the Balkenkreuz only. The faction represents the Heer and Kriegsmarine only. Badges and ensigns carrying party symbols were painted out or redrawn, and the music is pre-1933 traditional marches only.

---

## 🚀 Installation

**Requires:** 0 A.D. 0.28.0 (Alpha 28).

1. Clone this repository.
2. Link or copy the mod folders into your 0 A.D. mods directory:
   - macOS: `~/Library/Application Support/0ad/mods/`
   - Linux: `~/.local/share/0ad/mods/`
   - Windows: `Documents\My Games\0ad\mods\`

   ```bash
   ln -s "$PWD/ww2_usa" "$HOME/Library/Application Support/0ad/mods/ww2_usa"
   ln -s "$PWD/ww2_wehrmacht" "$HOME/Library/Application Support/0ad/mods/ww2_wehrmacht"
   ```
3. Start 0 A.D., open **Settings → Mod Selection**, enable one or both mods after `public`, then **Save and Restart**.
4. In a skirmish, pick **US Army (1944)** or **Wehrmacht 1944**.

### Command-line launch

US Army vs. Wehrmacht, both played by Petra:

```bash
"/Applications/0 A.D..app/Contents/MacOS/pyrogenesis" -mod=public -mod=ww2_usa -mod=ww2_wehrmacht -mod=ww2_nippon -autostart="random/mainland" -autostart-seed=1944 -autostart-players=2 -autostart-civ=1:usa -autostart-civ=2:wehrmacht -autostart-ai=1:petra -autostart-ai=2:petra -autostart-player=1
```

To run a single faction, load only its mod and set the other player to a base civ such as `rome`.

---

## 🔗 Shared layer

All mods ship the same *shared layer* (components including the Airstrip aircraft, GUI hooks, the anti-aircraft rule, muzzle flashes, tracers, impact sounds, Petra patches), byte-identical and listed in each mod's `ww2_shared.manifest`. Either mod can be loaded alone, or together in any order, without conflicts. Do not edit a shared file in only one mod: the copies must stay identical.

---

## 🛠️ How the mods are built

All assets are generated from the Spring: 1944 sources by a reproducible Python and headless Blender pipeline (kept outside this repository): native PMD/PSA model and animation encoders, S3O/DAE mesh conversion, an FK animation solver, scripted Blender models, texture bakes and portraits, Vorbis audio generation, simulation template and actor generation, a static validator (XML, references, binary integrity, RelaxNG schemas) and a headless soak test with Petra AI.

---

## 📜 License and credits

- Models, textures, animations and audio adapted from **Spring: 1944** are CC BY-NC 3.0.
- Mod scripts, simulation templates and actor definitions are GPL-2.0-or-later.
- These mods are strictly non-commercial.

See [LICENSE.md](LICENSE.md) and [CREDITS.md](CREDITS.md).
