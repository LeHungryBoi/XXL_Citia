export type ScreenId = 'title' | 'map' | 'freeplay' | 'vn' | 'rhythm' | 'minigame' | 'results';

export type DistrictId = 'arcade' | 'shrine' | 'livehouse' | 'skytower';

export type PlayableCharId = 'raiga' | 'tetsuo' | 'goro' | 'kurokiba';

export type CharacterId = PlayableCharId | 'narrator';

export type ExpressionIndex = 0 | 1 | 2 | 3;

export type OutfitId = 'default' | 'shrine' | 'cyber';

export type CostumeId =
  | 'default'
  | 'shrine'
  | 'cyber'
  | 'tetsuo_default'
  | 'tetsuo_fest'
  | 'tetsuo_neon'
  | 'goro_default'
  | 'goro_street'
  | 'goro_gold'
  | 'kurokiba_default'
  | 'kurokiba_yukata'
  | 'kurokiba_cyber';

export type TitleId =
  | 'rookie'
  | 'neon_fanatic'
  | 'iron_bear_friend'
  | 'shrine_guardian'
  | 'midnight_wolf'
  | 'hyper_breaker'
  | 'xxl_legend';

export type TitleTier = 'cyan' | 'gold' | 'crimson' | 'magenta' | 'prismatic';

export type NoteType = 'tap' | 'hold' | 'flick_left' | 'flick_right' | 'flick_up';

export type JudgmentType = 'perfect' | 'great' | 'good' | 'miss';

export type DifficultyId = 'medium' | 'hard' | 'master' | 'extreme';
export type LevelDifficultyId = 'lv6' | 'lv7' | 'lv8' | 'lv9' | 'lv10' | 'lv11' | 'lv12' | 'lv13' | 'lv14' | 'lv15';
export type ChartDifficultyId = DifficultyId | LevelDifficultyId;

export interface ChartNote {
  id: number;
  lane: 0 | 1 | 2 | 3;
  beat: number;
  endBeat?: number;
  type: NoteType;
}

export type PhraseStyle =
  | 'intro_breathe'
  | 'synco_groove'
  | 'burst_rest'
  | 'triplet_cascade'
  | 'jack_punch'
  | 'hold_poly'
  | 'gallop_rock'
  | 'stair_accel'
  | 'trill_riff'
  | 'climax_stream'
  | 'extreme_apex';

export interface PhraseBlock {
  startBeat: number;
  endBeat: number;
  style: PhraseStyle;
  tier: 1 | 2 | 3 | 4; // 1=Medium, 2=Hard, 3=Master, 4=Extreme
  seed: number;
}

export interface DifficultyChartSpec {
  difficulty: ChartDifficultyId;
  level: number; // Standard 6..10, Extreme may exceed 10 (11..15+)
  label: string; // e.g., "Medium Lv.6"
  zhName: string; // e.g., "中等"
  notes: ChartNote[];
}

export interface SongDef {
  id: string;
  title: string;
  subtitleEn: string;
  genre: string;
  bpm: number;
  totalBeats: number;
  style: 'neon_electro' | 'neo_rock' | 'speedcore' | 'synth_finale';
  audioPath: string;
  coverPath: string;
  previewStartSec: number;
  previewDurationSec: number;
  noLoop?: boolean;
  storyDefaultDifficulty: DifficultyId;
  charts: Record<DifficultyId, DifficultyChartSpec>;
  additionalCharts?: Record<LevelDifficultyId, DifficultyChartSpec>;
}

export interface SongChart {
  id: string;
  title: string;
  genre: string;
  bpm: number;
  difficulty: ChartDifficultyId;
  difficultyLevel: number;
  difficultyLabel: string;
  totalBeats: number;
  style: 'neon_electro' | 'neo_rock' | 'speedcore' | 'synth_finale';
  audioPath: string;
  noLoop?: boolean;
  notes: ChartNote[];
}

export interface ChartRecord {
  score: number;
  maxCombo: number;
  rank: 'S' | 'A' | 'B' | 'C' | 'D';
  accuracy: number;
  cleared: boolean;
}

export interface StoryChoice {
  text: string;
  rewardCoins?: number;
  rewardCrystals?: number;
  affinityText?: string;
  nextIndex?: number;
}

export interface StoryLine {
  speaker: CharacterId;
  speakerName: string;
  text: string;
  leftChar?: { id: CharacterId; expr: ExpressionIndex };
  rightChar?: { id: CharacterId; expr: ExpressionIndex };
  comicBanner?: string;
  choices?: StoryChoice[];
}

export type MiniGameType = 'parry' | 'circuit';

export interface QuestDef {
  id: string;
  district: DistrictId;
  kind: 'main' | 'free';
  title: string;
  subtitle: string;
  description: string;
  requiresMainStage?: number;
  mainStageIndex?: number;
  storyLines: StoryLine[];
  combatSongId?: string;
  miniGame?: {
    type: MiniGameType;
    difficulty: 1 | 2;
    title: string;
    subtitle: string;
  };
  rewardCoins: number;
  rewardCrystals: number;
}

export interface RandomEventChoice {
  label: string;
  outcomeText: string;
  coins?: number;
  crystals?: number;
  launchParry?: boolean;
}

export interface RandomEventDef {
  id: string;
  district: DistrictId;
  title: string;
  description: string;
  choices: RandomEventChoice[];
}

export interface DistrictDef {
  id: DistrictId;
  name: string;
  subtitle: string;
  description: string;
  icon: string;
  bgPath: string;
  mapX: number; // percentage 0..100
  mapY: number; // percentage 0..100
}

export interface CostumeDef {
  id: CostumeId;
  characterId: PlayableCharId;
  name: string;
  tag: string;
  description: string;
  costTokens: number;
  spritePath: string;
  singleFrame: boolean;
  hpBonus?: number;
  scoreMult?: number;
  feverMult?: number;
}

export interface OutfitDef {
  id: OutfitId;
  name: string;
  description: string;
  costCoins: number;
  spritePath: string;
  singleFrame: boolean;
  hpBonus: number;
  scoreMult: number;
  feverMult: number;
}

export interface TitleDef {
  id: TitleId;
  name: string;
  description: string;
  costTokens: number;
  tier: TitleTier;
}

export interface UpgradeDef {
  id: 'focus' | 'reflex' | 'network';
  name: string;
  description: string;
  maxLevel: number;
  baseCostCrystals: number;
}

export interface SaveData {
  schemaVersion: number;
  coins: number;
  crystals: number;
  neonTokens: number;
  mainStageCleared: number; // 0..4
  completedQuests: string[];
  unlockedOutfits: OutfitId[];
  equippedOutfit: OutfitId;
  unlockedCostumes: Record<PlayableCharId, CostumeId[]>;
  equippedCostumes: Record<PlayableCharId, CostumeId>;
  unlockedTitles: TitleId[];
  equippedTitle: TitleId;
  upgrades: {
    focus: number;
    reflex: number;
    network: number;
  };
  highScores: Record<string, number>;
  chartRecords: Record<string, ChartRecord>;
  hiSpeed: number;
  audioOffsetMs: number;
  sfxVolume: number;
  muted: boolean;
  autoplay: boolean;
}

export interface RhythmResult {
  songId: string;
  songTitle: string;
  difficulty: ChartDifficultyId;
  difficultyLevel: number;
  difficultyLabel: string;
  cleared: boolean;
  autoplay: boolean;
  score: number;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  accuracy: number;
  rank: 'S' | 'A' | 'B' | 'C' | 'D';
}

export interface MiniGameResult {
  title: string;
  cleared: boolean;
  score: number;
  hits: number;
  total: number;
  rank: 'S' | 'A' | 'B' | 'C';
}

export interface GameHandle {
  state: {
    screen: 'title' | 'playing' | 'gameover';
    subScreen: ScreenId;
    score: number;
    lives: number;
    coins: number;
    crystals: number;
    neonTokens: number;
    equippedTitle: TitleId;
    unlockedTitles: TitleId[];
    equippedCostumes: Record<PlayableCharId, CostumeId>;
    unlockedCostumes: Record<PlayableCharId, CostumeId[]>;
    mainStageCleared: number;
    activeSongId?: string;
    activeDifficulty?: ChartDifficultyId;
    activeDifficultyLevel?: number;
    autoplay?: boolean;
    sfxVolume?: number;
    previewActive?: boolean;
    previewPlaying?: boolean;
    previewSongPath?: string | null;
    player: {
      outfit: OutfitId;
      title: TitleId;
      combo: number;
      hp: number;
    };
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  debugStartRhythm?: (songId?: string, difficulty?: ChartDifficultyId, autoplay?: boolean) => void;
  debugStartMiniGame?: (type?: MiniGameType) => void;
  debugStartStory?: (questId?: string) => void;
  debugOpenFreePlay?: () => void;
  debugOpenWardrobe?: (tab?: 'costumes' | 'titles' | 'upgrades', charId?: PlayableCharId) => void;
  debugOpenDevPreview?: (tab?: 'chars' | 'bgs' | 'events') => void;
  debugGrantTokens?: (amount: number) => void;
  debugSimulateRhythmFinish?: (
    songId?: string,
    difficulty?: ChartDifficultyId,
    score?: number,
    rank?: 'S' | 'A' | 'B' | 'C' | 'D',
    cleared?: boolean,
    autoplay?: boolean
  ) => void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get: <T>(key: string, defaultValue?: T) => Promise<T>;
        set: (key: string, value: unknown) => Promise<void>;
        delete: (key: string) => Promise<void>;
        onAutoSave?: (
          callback: () => Record<string, unknown>,
          options?: { intervalMs?: number }
        ) => () => void;
      };
      gamepad?: {
        setControls?: (config: unknown) => void;
      };
    };
  }
}
