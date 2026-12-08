# Credits

## Spring: 1944 Project

The models, textures, animations and WWII audio in all mods are adapted from the open-source **Spring: 1944** project (https://spring1944.net / https://github.com/spring1944).

### Developers and artists
- **Nemo**: Lead Developer (Game Design, Balance, Animation, Scripting, Writing)
- **M_26_7**: Co-Lead Artist (3D Models, UV Mapping, Texturing)
- **FLOZi**: Lead Developer (3D Models, UV Mapping, Scripting)
- **Yuritch**: Co-Lead Artist (3D Models)
- **Neddie**: 2D Artwork, Voices (including the American voices)
- **Zerggin**: Lua Developer
- **Tobi**: AI & Engine Coding
- Contributors: Dash_Riprock, Rattle, Quantum, Gnomre, Zsinj, Hootie, Felix, Neuralize, Secure, Peet, Snipawolf, Journier, Kartoffel200, bobthedinosaur, ash2life, N3mesis.

## Sound and music

### Imperial Japan 1944 (`ww2_nippon`)
- Japanese small arms, cannons and aircraft cannon from the Spring: 1944 sound library (`JPN_*`).
- Japanese voice clips: the three Spring: 1944 clips (`JPN_GEN_OK1/2`, `JPN_GEN_SELECT1`), re-used for every voice action.
- Music: public-domain recordings from Wikimedia Commons: Kimigayo and Kimigayo March (1909 recording) and Gunkan Koshinkyoku (1913 recording by Fumiko Nosho, composed by Tokichi Setoguchi).

### Red Army 1944 (`ww2_ussr`)
- Soviet small arms, cannons, Katyusha rockets, vehicle engines and explosions from the Spring: 1944 sound library (`RUS_*`).
- Russian infantry and tank-crew voice clips: Spring: 1944 Russian voice set (`sounds/RUS/Infantry`, `sounds/RUS/Tank`).
- Music: *Farewell of Slavianka* (Vasily Agapkin, 1912; public domain), two recordings by the United States Coast Guard Band (US government works) from Wikimedia Commons.

### Shared
- Generic death, building collapse and ricochet sounds referenced from the 0 A.D. Public mod (Wildfire Games).
- Bullet impact sounds (dirt hits, metal hits): synthesized for these mods (`generate_bullet_impact_sounds.py`).

### US Army 1944 (`ww2_usa`)
- US small arms, vehicle engines and explosion effects from the Spring: 1944 sound library.
- `.50 cal` sound effects by Mike Koenig (CC BY 3.0).
- US infantry voice clips: Spring: 1944 American voice pack (Neddie et al.).
- Naval launch and gun sounds: `4_5in.wav` and `US_76mm.wav` (Spring: 1944).

### Wehrmacht 1944 (`ww2_wehrmacht`)
- German small arms, cannons, Nebelwerfer, vehicle engines and explosions from the Spring: 1944 sound library (`GER_*`).
- German infantry and tank-crew voice clips: Spring: 1944 German voice set.
- Music: traditional German military marches composed before 1933 (Alte Kameraden, Yorckscher Marsch, Königgrätzer Marsch, Hohenfriedberger Marsch), public-domain recordings from Wikimedia Commons. No Nazi-era music is used.

## Models

### US Army 1944 (`ww2_usa`)
- Infantry, vehicles and guns: Spring: 1944 US models.
- Landing Craft Infantry: Spring: 1944 `USLCSL` hull (LCS(L), built on the LCI(L) hull) with the `USPT103_Turret_Twin50` mounts.
- Destroyer: Spring: 1944 `USSC` sub chaser hull with its `USSC_Turret_76mm` / `USSC_Turret_20mm` mounts.
- Fletcher Class Destroyer: Spring: 1944 `GERT196` hull and `GERT196_Turret_105` mounts, repainted US Navy grey with the US ensign from the `USSC` sheet.
- Missile: Spring: 1944 `Rocket_HVAR`.
- Command Bunker: Spring: 1944 `GERHQBunker` geometry with new baked textures (board-formed concrete, armoured cupolas, `blender_bakes.py`).
- Naval Base: scripted in Blender for this mod (pier on timber piles, lattice-boom portal crane, transit shed, Quonset hut, fuel tanks, AA pit, signal mast), textures baked from procedural Cycles materials (`blender_bakes.py`), AI-assisted.
- Tents, watchtowers, pillboxes and props: scripted in Blender (`blender_models.py`).

### Wehrmacht 1944 (`ww2_wehrmacht`)
- Infantry, vehicles, guns, ships and bunkers: Spring: 1944 `GER*` models. The Flammenwerfer reuses the Spring: 1944 flamethrower pack and nozzle on a German rifleman body.
- Kriegsmarine ships: `GERMFP`, `GERMAL`, `GERT196`, `GERSBoot` hulls with their turrets.
- Headquarters and Command Bunker: Spring: 1944 `GERHQBunker` / `GERBarracksBunker` geometry with new baked textures (board-formed concrete, armoured cupolas).
- Naval Base, Feldlazarett, Unterstand tent, MG-Bunker, watchtower and props: scripted in Blender for this mod (`blender_bakes.py`, `blender_models.py`), AI-assisted.

### Imperial Japan 1944 (`ww2_nippon`)
- Infantry, tanks, guns, trucks, boats and the Ki-43 and Ki-51 aircraft: Spring: 1944 `JPN*` models and textures. HQ, barracks, tank and gun yards, tents and storage: Spring: 1944 `JPN*` buildings.
- Command Bunker: Spring: 1944 `GERBarracksBunker` geometry with new baked textures.
- Airstrip, Naval Base, Field Hospital, MG Bunker, watchtower and props: scripted in Blender for this mod (`blender_bakes.py`, `blender_models.py`), AI-assisted.

### Red Army 1944 (`ww2_ussr`)
- Infantry, tanks, self-propelled guns, guns, trucks and the 15-ton Army tender: Spring: 1944 `RUS*` models and textures. Headquarters, field kitchen, barracks, tank and artillery yards and the sandbag MG wall tower: Spring: 1944 `RUS*` buildings. Dugout, supply depot, railhead depot and walls: Spring: 1944 `GEN*` models.
- Li-2 transport: the Spring: 1944 `USC47` mesh (the Li-2 is the licence-built DC-3), retextured.
- Command Bunker: Spring: 1944 `GERBarracksBunker` geometry with new baked textures.
- River Flotilla Pier, Field Hospital, MG bunker, watchtower and props: scripted in Blender for this mod (`blender_bakes.py`, `blender_models.py`), AI-assisted. Shoulder boards, Zhukov's service cap and the red-star banner: drawn for this mod (`textures.py`).

### Shared
- Naval Base rubble and foundations in all mods are the 0 A.D. Public mod's dock ones (Wildfire Games), referenced by path.
- Muzzle flashes, tracers, impact and click sounds, components and the Petra patches form the shared layer used by all mods.

## Wehrmacht symbol policy

Recognition marks are the Balkenkreuz only. The Spring: 1944 army-eagle badges and ensigns that carry party symbols were painted out or redrawn; this faction represents the Heer and Kriegsmarine only.

## Imperial Japan symbol policy

Markings are historical: the Hinomaru roundel on aircraft and vehicles and the Rising Sun on the headquarters, ensigns and army flag, as in Spring: 1944.

## Mod authorship and pipeline

Adaptations, PMD/PSA binary conversions, pose interpolators, scripted Blender models, 0 A.D. entity balance templates and civ definitions created for the 0 A.D. community. Scripted assets generated with AI assistance.
