# 0 A.D. 1944: WWII Faction Mods for 0 A.D. 0.28.0

Four World War II faction mods for **0 A.D. Alpha 28 (0.28.0)**:

| Folder | Mod | Civ code | Faction |
|---|---|---|---|
| [`ww2_usa/`](ww2_usa) | WWII: US Army 1944 | `usa` | United States Army, 1944 |
| [`ww2_wehrmacht/`](ww2_wehrmacht) | WWII: Wehrmacht 1944 | `wehrmacht` | German Army (Heer) and Navy (Kriegsmarine), 1944 |
| [`ww2_nippon/`](ww2_nippon) | WWII: Imperial Japan 1944 | `nippon` | Imperial Japanese Army, Navy and Army Air Force, 1944 |
| [`ww2_ussr/`](ww2_ussr) | WWII: Red Army 1944 | `ussr` | Soviet Red Army, 1944 |

All four share the `ww2` culture and include skeletal animations, bullet tracers, ballistic damage, NCO squad auras, motorised armour, towed guns and Petra AI support. Each mod works on its own, and any of them can be enabled together so the factions can fight each other.

---

## Damage model

- **Pierce:** small arms, rifles and machine guns. Deadly against infantry, weak against concrete and armour.
- **Crush:** high explosive and anti-tank shells, rockets and artillery. Strong against fortifications and armour.
- **Hack:** unused.

---

## 🚀 Installation

**Requires:** 0 A.D. 0.28.0 (Alpha 28).

1. Clone this repository.
2. Link or copy the mod folders you want into your 0 A.D. mods directory:
   - macOS: `~/Library/Application Support/0ad/mods/`
   - Linux: `~/.local/share/0ad/mods/`
   - Windows: `Documents\My Games\0ad\mods\`

   ```bash
   for m in ww2_usa ww2_wehrmacht ww2_nippon ww2_ussr; do
     ln -s "$PWD/$m" "$HOME/Library/Application Support/0ad/mods/$m"
   done
   ```
3. Start 0 A.D., open **Settings → Mod Selection**, enable the mods you want after `public`, then **Save and Restart**.
4. In a skirmish, pick **US Army (1944)**, **Wehrmacht 1944**, **Imperial Japan 1944** or **Red Army 1944**.

### Command-line launch

All four factions loaded, US Army vs. Red Army, both played by Petra:

```bash
"/Applications/0 A.D..app/Contents/MacOS/pyrogenesis" -mod=public -mod=ww2_usa -mod=ww2_wehrmacht -mod=ww2_nippon -mod=ww2_ussr -autostart="random/mainland" -autostart-seed=1944 -autostart-players=2 -autostart-civ=1:usa -autostart-civ=2:ussr -autostart-ai=1:petra -autostart-ai=2:petra -autostart-player=1
```

To run a single faction, load only its mod and set the other player to a base civ such as `rome`.

---

## 🔗 Shared layer

All mods ship the same *shared layer* (components including the Airstrip aircraft, GUI hooks, the anti-aircraft rule, muzzle flashes, tracers, impact sounds, Petra patches), byte-identical and listed in each mod's `ww2_shared.manifest`. Any mod can be loaded alone, or together with the others in any order, without conflicts. Do not edit a shared file in only one mod: the copies must stay identical.

---

## 🛠️ How the mods are built

All assets are generated from the Spring: 1944 sources by a reproducible Python and headless Blender pipeline (kept outside this repository): native PMD/PSA model and animation encoders, S3O/DAE mesh conversion, an FK animation solver, scripted Blender models, texture bakes and portraits, Vorbis audio generation, simulation template and actor generation, a static validator (XML, references, binary integrity, RelaxNG schemas) and a headless soak test with Petra AI.

---

## 📜 License and credits

- Models, textures, animations and audio adapted from **Spring: 1944** are CC BY-NC 3.0.
- Mod scripts, simulation templates and actor definitions are GPL-2.0-or-later.
- These mods are strictly non-commercial.

See [LICENSE.md](LICENSE.md) and [CREDITS.md](CREDITS.md).
