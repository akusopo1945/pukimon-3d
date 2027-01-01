export interface RegionPalette {
  grassA: number;
  grassB: number;
  pathA: number;
  pathB: number;
  water: number;
  waterBed: number;
  lava: number;
  trunk: number;
  leafA: number;
  leafB: number;
  rock: number;
  sky: number;
  hemiSky: number;
  hemiGround: number;
  fogNear: number;
  fogFar: number;
}

export interface RegionDef {
  id: string;
  name: string;
  tagline: string;
  palette: RegionPalette;
}

export const REGIONS: Record<string, RegionDef> = {
  palmwind: {
    id: 'palmwind',
    name: 'PALMWIND',
    tagline: 'Where every journey starts',
    palette: {
      grassA: 0x6cbf5a, grassB: 0x63b552, pathA: 0xdcc48f, pathB: 0xd2b981,
      water: 0x3f8fd6, waterBed: 0x2f6f8f, lava: 0xff5a1f,
      trunk: 0x7a5230, leafA: 0x2f8f4e, leafB: 0x3aa35c, rock: 0x8b8f96,
      sky: 0x8ec9e8, hemiSky: 0xdff1ff, hemiGround: 0x4a6b3f, fogNear: 22, fogFar: 60,
    },
  },
  mosswood: {
    id: 'mosswood',
    name: 'MOSS-WOOD',
    tagline: 'Where old roots whisper',
    palette: {
      grassA: 0x4f9f5a, grassB: 0x468f52, pathA: 0xb99b6b, pathB: 0xa98b5c,
      water: 0x3a86c8, waterBed: 0x265f7a, lava: 0xff5a1f,
      trunk: 0x5b3e28, leafA: 0x1f6f3f, leafB: 0x2a804a, rock: 0x7b8a80,
      sky: 0x7fb0a0, hemiSky: 0xcfe8d8, hemiGround: 0x2f4a35, fogNear: 16, fogFar: 52,
    },
  },
  ember: {
    id: 'ember',
    name: 'EMBER RIDGE',
    tagline: 'Where stone remembers fire',
    palette: {
      grassA: 0x7d6353, grassB: 0x745a4b, pathA: 0x5c4b44, pathB: 0x52423c,
      water: 0x8a5a3f, waterBed: 0x4a3830, lava: 0xff5a1f,
      trunk: 0x4a3526, leafA: 0x6b5a3a, leafB: 0x7a6844, rock: 0x6f6a68,
      sky: 0x6a4f4a, hemiSky: 0xffd9c2, hemiGround: 0x3a2a24, fogNear: 14, fogFar: 48,
    },
  },
  tidal: {
    id: 'tidal',
    name: 'TIDAL SHORE',
    tagline: 'Where the tide writes the map',
    palette: {
      grassA: 0xe8d5a3, grassB: 0xdfca94, pathA: 0xd6b87a, pathB: 0xcbae70,
      water: 0x2fa8d8, waterBed: 0x1f7fa8, lava: 0xff5a1f,
      trunk: 0x8a6a3f, leafA: 0x2f9f6a, leafB: 0x3ab57a, rock: 0xa8a29a,
      sky: 0x8fd3f0, hemiSky: 0xe6f6ff, hemiGround: 0x8a7a55, fogNear: 24, fogFar: 66,
    },
  },
  frostpeak: {
    id: 'frostpeak',
    name: 'FROSTPEAK',
    tagline: 'Where winter keeps its secrets',
    palette: {
      grassA: 0xe6f0f7, grassB: 0xdbe8f2, pathA: 0xb9c9d8, pathB: 0xafc0d0,
      water: 0x7fd4e8, waterBed: 0x4f9fb8, lava: 0xff5a1f,
      trunk: 0x5b4a3a, leafA: 0x3f7f6a, leafB: 0x4f9f82, rock: 0x9fb4c4,
      sky: 0xa9cfe6, hemiSky: 0xeaf6ff, hemiGround: 0x7a94a8, fogNear: 18, fogFar: 56,
    },
  },
};

export function regionOfMap(mapId: string): string {
  return mapId === 'mosswood' ? 'mosswood' : mapId === 'ember' ? 'ember' : mapId === 'tidal' ? 'tidal' : mapId === 'frostpeak' ? 'frostpeak' : 'palmwind';
}
