import { ChartRecord, CostumeId, OutfitId, PlayableCharId, SaveData, TitleId } from './types';

const SAVE_KEY = 'xxl_citia_save_v1';
const memoryFallback = new Map<string, string>();

const VALID_CHAR_COSTUMES: Record<PlayableCharId, CostumeId[]> = {
  raiga: ['default', 'shrine', 'cyber'],
  tetsuo: ['tetsuo_default', 'tetsuo_fest', 'tetsuo_neon'],
  goro: ['goro_default', 'goro_street', 'goro_gold'],
  kurokiba: ['kurokiba_default', 'kurokiba_yukata', 'kurokiba_cyber'],
};

const DEFAULT_CHAR_COSTUME: Record<PlayableCharId, CostumeId> = {
  raiga: 'default',
  tetsuo: 'tetsuo_default',
  goro: 'goro_default',
  kurokiba: 'kurokiba_default',
};

const VALID_TITLES: TitleId[] = [
  'rookie',
  'neon_fanatic',
  'iron_bear_friend',
  'shrine_guardian',
  'midnight_wolf',
  'hyper_breaker',
  'xxl_legend',
];

export const DEFAULT_SAVE: SaveData = {
  schemaVersion: 3,
  coins: 80,
  crystals: 20,
  neonTokens: 40,
  mainStageCleared: 0,
  completedQuests: [],
  unlockedOutfits: ['default'],
  equippedOutfit: 'default',
  unlockedCostumes: {
    raiga: ['default'],
    tetsuo: ['tetsuo_default'],
    goro: ['goro_default'],
    kurokiba: ['kurokiba_default'],
  },
  equippedCostumes: {
    raiga: 'default',
    tetsuo: 'tetsuo_default',
    goro: 'goro_default',
    kurokiba: 'kurokiba_default',
  },
  unlockedTitles: ['rookie'],
  equippedTitle: 'rookie',
  upgrades: {
    focus: 0,
    reflex: 0,
    network: 0,
  },
  highScores: {},
  chartRecords: {},
  hiSpeed: 1.75,
  audioOffsetMs: 0,
  sfxVolume: 0.35,
  muted: false,
  autoplay: false,
};

function sanitizeChartRecords(raw: unknown): Record<string, ChartRecord> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, ChartRecord> = {};
  const validRanks = new Set(['S', 'A', 'B', 'C', 'D']);
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const rec = v as Partial<ChartRecord>;
    const rank = typeof rec.rank === 'string' && validRanks.has(rec.rank) ? rec.rank : 'C';
    out[k] = {
      score: Number.isFinite(rec.score) ? Math.max(0, Math.floor(rec.score!)) : 0,
      maxCombo: Number.isFinite(rec.maxCombo) ? Math.max(0, Math.floor(rec.maxCombo!)) : 0,
      rank: rank as ChartRecord['rank'],
      accuracy: Number.isFinite(rec.accuracy) ? Math.max(0, Math.min(100, rec.accuracy!)) : 0,
      cleared: Boolean(rec.cleared),
    };
  }
  return out;
}

function sanitizeSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_SAVE);
  }
  const r = raw as Partial<SaveData>;
  const validOutfits: OutfitId[] = ['default', 'shrine', 'cyber'];
  const legacyUnlocked: OutfitId[] = Array.isArray(r.unlockedOutfits)
    ? r.unlockedOutfits.filter((o): o is OutfitId => validOutfits.includes(o as OutfitId))
    : ['default'];
  if (!legacyUnlocked.includes('default')) legacyUnlocked.unshift('default');

  const rawUnlockedCostumes =
    r.unlockedCostumes && typeof r.unlockedCostumes === 'object' ? r.unlockedCostumes : undefined;
  const rawEquippedCostumes =
    r.equippedCostumes && typeof r.equippedCostumes === 'object' ? r.equippedCostumes : undefined;

  const unlockedCostumes: Record<PlayableCharId, CostumeId[]> = {
    raiga: [],
    tetsuo: [],
    goro: [],
    kurokiba: [],
  };
  const equippedCostumes: Record<PlayableCharId, CostumeId> = {
    ...DEFAULT_CHAR_COSTUME,
  };

  (['raiga', 'tetsuo', 'goro', 'kurokiba'] as PlayableCharId[]).forEach((charId) => {
    const validSet = VALID_CHAR_COSTUMES[charId];
    const defId = DEFAULT_CHAR_COSTUME[charId];
    const rawList = rawUnlockedCostumes?.[charId];
    const list: CostumeId[] = Array.isArray(rawList)
      ? rawList.filter((id): id is CostumeId => validSet.includes(id as CostumeId))
      : charId === 'raiga'
        ? [...legacyUnlocked]
        : [defId];

    if (charId === 'raiga') {
      for (const leg of legacyUnlocked) {
        if (!list.includes(leg)) list.push(leg);
      }
    }
    if (!list.includes(defId)) list.unshift(defId);
    unlockedCostumes[charId] = list;

    const candidate =
      rawEquippedCostumes?.[charId] ?? (charId === 'raiga' ? r.equippedOutfit : defId);
    equippedCostumes[charId] =
      candidate && list.includes(candidate as CostumeId) ? (candidate as CostumeId) : defId;
  });

  const raigaUnlocked = unlockedCostumes.raiga.filter((o): o is OutfitId =>
    validOutfits.includes(o as OutfitId)
  );
  const raigaEquipped: OutfitId = validOutfits.includes(equippedCostumes.raiga as OutfitId)
    ? (equippedCostumes.raiga as OutfitId)
    : 'default';

  const unlockedTitles: TitleId[] = Array.isArray(r.unlockedTitles)
    ? r.unlockedTitles.filter((t): t is TitleId => VALID_TITLES.includes(t as TitleId))
    : ['rookie'];
  if (!unlockedTitles.includes('rookie')) unlockedTitles.unshift('rookie');

  const equippedTitle: TitleId =
    r.equippedTitle && unlockedTitles.includes(r.equippedTitle) ? r.equippedTitle : 'rookie';

  const up = r.upgrades && typeof r.upgrades === 'object' ? r.upgrades : DEFAULT_SAVE.upgrades;
  const highScores = r.highScores && typeof r.highScores === 'object' ? { ...r.highScores } : {};
  const chartRecords = sanitizeChartRecords(r.chartRecords);

  // Preserve legacy v1 high scores under hard difficulty if no per-chart record exists yet
  for (const [songId, score] of Object.entries(highScores)) {
    const legacyKey = `${songId}:hard`;
    if (Number.isFinite(score) && score > 0 && !chartRecords[legacyKey]) {
      chartRecords[legacyKey] = {
        score: Math.floor(score),
        maxCombo: 0,
        rank: 'B',
        accuracy: 0,
        cleared: true,
      };
    }
  }

  return {
    schemaVersion: 3,
    coins: Number.isFinite(r.coins) ? Math.max(0, Math.floor(r.coins!)) : DEFAULT_SAVE.coins,
    crystals: Number.isFinite(r.crystals) ? Math.max(0, Math.floor(r.crystals!)) : DEFAULT_SAVE.crystals,
    neonTokens: Number.isFinite(r.neonTokens)
      ? Math.max(0, Math.floor(r.neonTokens!))
      : DEFAULT_SAVE.neonTokens,
    mainStageCleared: Number.isFinite(r.mainStageCleared)
      ? Math.max(0, Math.min(4, Math.floor(r.mainStageCleared!)))
      : 0,
    completedQuests: Array.isArray(r.completedQuests)
      ? r.completedQuests.filter((q): q is string => typeof q === 'string')
      : [],
    unlockedOutfits: raigaUnlocked,
    equippedOutfit: raigaEquipped,
    unlockedCostumes,
    equippedCostumes,
    unlockedTitles,
    equippedTitle,
    upgrades: {
      focus: Number.isFinite(up.focus) ? Math.max(0, Math.min(5, Math.floor(up.focus))) : 0,
      reflex: Number.isFinite(up.reflex) ? Math.max(0, Math.min(5, Math.floor(up.reflex))) : 0,
      network: Number.isFinite(up.network) ? Math.max(0, Math.min(5, Math.floor(up.network))) : 0,
    },
    highScores,
    chartRecords,
    hiSpeed: Number.isFinite(r.hiSpeed) ? Math.max(1.0, Math.min(3.0, r.hiSpeed!)) : 1.75,
    audioOffsetMs: Number.isFinite(r.audioOffsetMs)
      ? Math.max(-120, Math.min(120, Math.round(r.audioOffsetMs! / 10) * 10))
      : 0,
    sfxVolume: Number.isFinite(r.sfxVolume)
      ? Math.max(0, Math.min(1, Math.round(r.sfxVolume! * 100) / 100))
      : DEFAULT_SAVE.sfxVolume,
    muted: Boolean(r.muted),
    autoplay: Boolean(r.autoplay),
  };
}

export async function loadSaveData(): Promise<{ data: SaveData; hasExisting: boolean }> {
  const storage = window.pillowfort?.storage;
  if (storage?.get) {
    try {
      const raw = await Promise.race([
        storage.get<unknown>(SAVE_KEY, null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 900)),
      ]);
      if (raw && typeof raw === 'object') {
        return { data: sanitizeSave(raw), hasExisting: true };
      }
      return { data: structuredClone(DEFAULT_SAVE), hasExisting: false };
    } catch {
      return { data: structuredClone(DEFAULT_SAVE), hasExisting: false };
    }
  }

  try {
    const str = window.localStorage.getItem(SAVE_KEY) ?? memoryFallback.get(SAVE_KEY);
    if (str) {
      return { data: sanitizeSave(JSON.parse(str)), hasExisting: true };
    }
  } catch {
    const str = memoryFallback.get(SAVE_KEY);
    if (str) {
      return { data: sanitizeSave(JSON.parse(str)), hasExisting: true };
    }
  }
  return { data: structuredClone(DEFAULT_SAVE), hasExisting: false };
}

export function persistSaveData(data: SaveData): void {
  const storage = window.pillowfort?.storage;
  if (storage?.set) {
    void storage.set(SAVE_KEY, data).catch(() => {});
    return;
  }
  const serialized = JSON.stringify(data);
  memoryFallback.set(SAVE_KEY, serialized);
  try {
    window.localStorage.setItem(SAVE_KEY, serialized);
  } catch {
    // Sandboxed iframe without localStorage; memoryFallback already updated
  }
}

export function registerAutoSave(getData: () => SaveData): () => void {
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(() => ({ [SAVE_KEY]: getData() }), { intervalMs: 12000 });
  }
  return () => {};
}
