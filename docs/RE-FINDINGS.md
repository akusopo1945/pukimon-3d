# Reverse-Engineering Findings (REA)

Analysis target: original *Pokémon 3D* release **0.61.2** downloaded from pokemon3d.net into `/root/game/rea-work/target/0.61.2.Release.zip` (~264 MB). Performed with the REA (`reverse-engineer-anything`) skill; used for understanding structure and gameplay patterns only. No original assets, maps, scripts, or names were copied into PUKIMON 3D.

## Package overview

- Engine: MonoGame/XNA, .NET Framework app (`Pokemon3D.exe`, `MonoGame.Framework.dll`, `SharpDX.*`, `NAudio.*`).
- Content: `Content/Data/` contains **4,923 files (~30 MB)** of game data; `Content/` also has XNB effects/fonts/GUI textures.
- Data files are **plain text** with a custom tagged format, not binary. Readable directly without decompilation.

## Data format (`LEV` / `ENT`)

Sample map (`Content/Data/maps/barktown.dat`):

```
{"Level"{LEV[{"Name"{str[New Bark Town]}}{"MusicLoop"{str[barktown]}}]}}
{"Actions"{LEV[{"CanTeleport"{bool[1]}}{"CanDig"{bool[0]}}{"CanFly"{bool[1]}}...]}}
Floors:
Grass:
{"Floor"{ENT[{"SeasonTexture"{str[Grass]}}{"Size"{intArr[25,28]}}{"Position"{intArr[0,0,0]}}{"TexturePath"{str[BarkTown]}}{"Texture"{rec[112,0,16,16]}}]}}
...
Warps:
Route 29:
{"Entity"{ENT[{"EntityID"{str[WarpBlock]}}{"Position"{sngArr[-1,0,14]}}{"TexturePath"{str[Routes]}}{"Textures"{recArr[[128,16,16,16]]}}{"Collision"{bool[1]}}{"Action"{int[0]}}...]}}
```

Key observations:

- Tags: `LEV[...]` list/level blocks, `ENT[...]` entity blocks, typed values `str[...]`, `int[...]`, `bool[...]`, `sngArr[...]`, `intArr[...]`, `rec[...]`, `recArr[...]`.
- Map files are sectioned by human-readable labels (`Floors:`, `Grass:`, `Flowers:`, `Sand:`, `Warps:`, `TreeWalls:`, `Entrance Floors:`, etc.).
- Tiles/entities carry `Position`, `Size`, `TexturePath`, `Texture`/`Textures` atlas rects, `Collision`, `Rotation`, `Scale`, `SeasonTexture`, `EntityID` (e.g. `WarpBlock`, `WallBlock`, `WarpBlock` with `AdditionalValue` like `routes\route27.dat,-1,0,6,0` for destination), `Action`, `Script` hooks, and `MapScript` references.
- Warps encode destination map file + tile coordinates, matching our tile-warp model.
- Regions use directory trees (`maps/<region>/...`, `maps/battle/...`) with numeric/interior maps per town.

## Design takeaways used in PUKIMON 3D

- Tile-grid overworld with per-tile floors, collidable props (trees/walls/water), and tile-triggered warps.
- Text-keyed entities for NPCs/signs/warps and per-map wild encounter tables.
- Separate battle scene with turn-based rules and per-species stats/moves.
- Implemented from scratch in TypeScript/Three.js with original data and low-poly procedural visuals.
