import { ChartDifficultyId, DifficultyChartSpec, DifficultyId, LevelDifficultyId, SongChart, SongDef } from '../types';
import { GAY_ROCK_ANTHEM_NOTES } from './gayRockChart';
import { HYPER_BREAK_NOTES } from './hyperBreakChart';
import { I_AINT_GAY_NOTES } from './iAintGayChart';
import { IM_GAY_LEVEL_NOTES, IM_GAY_LEVEL_ORDER, IM_GAY_NOTES } from './imGayChart';
import { SUPER_MEGA_GAY_NOTES } from './superMegaGayChart';
import { NEON_PULSE_CHARTS } from './neonPulseChart';
import { CRIMSON_SHAMISEN_CHARTS } from './crimsonShamisenChart';
import { SKY_OVERDRIVE_CHARTS } from './skyOverdriveChart';
import { DIFFICULTY_META } from './chartBuilder';

/**
 * ============================================================================
 * RHYTHM GAME CHARTING RULE (MANDATORY FOR ALL NEW SONGS & CHARTS):
 * Every note placed in a chart MUST strictly correspond to an actual audible
 * musical event in the song (vocal syllable/phrase onset, synth/guitar riff,
 * chord stab, or kick/snare/tom drum hit). Because hitting a note triggers a
 * crisp hit SFX, every single tap, hold, and flick must feel 100% locked to
 * the rhythm of the music—never add arbitrary off-beat filler just for density.
 * ============================================================================
 */

export { DIFFICULTY_ORDER, DIFFICULTY_META } from './chartBuilder';
export { IM_GAY_LEVEL_ORDER } from './imGayChart';

export const SONGS: Record<string, SongDef> = {
  neon_pulse: {
    id: 'neon_pulse',
    title: '霓虹脈動',
    subtitleEn: 'NEON PULSE',
    genre: '電音霓虹',
    bpm: 128,
    totalBeats: 64,
    style: 'neon_electro',
    audioPath: 'assets/audio/song_neon_pulse.mp3',
    coverPath: 'assets/backgrounds/bg_arcade.png',
    previewStartSec: 6,
    previewDurationSec: 14,
    storyDefaultDifficulty: 'medium',
    charts: NEON_PULSE_CHARTS,
  },
  crimson_shamisen: {
    id: 'crimson_shamisen',
    title: '緋櫻電弦',
    subtitleEn: 'CRIMSON SHAMISEN',
    genre: '和風新搖滾',
    bpm: 144,
    totalBeats: 72,
    style: 'neo_rock',
    audioPath: 'assets/audio/song_crimson_shamisen.mp3',
    coverPath: 'assets/backgrounds/bg_shrine.png',
    previewStartSec: 12,
    previewDurationSec: 16,
    storyDefaultDifficulty: 'medium',
    charts: CRIMSON_SHAMISEN_CHARTS,
  },
  hyper_break: {
    id: 'hyper_break',
    title: '極速破界',
    subtitleEn: 'HYPER BREAK',
    genre: '極速核',
    bpm: 172,
    totalBeats: 268,
    style: 'speedcore',
    audioPath: 'assets/audio/song_hyper_break.mp3',
    coverPath: 'assets/backgrounds/bg_livehouse.png',
    previewStartSec: 22.33,
    previewDurationSec: 16,
    noLoop: true,
    storyDefaultDifficulty: 'hard',
    charts: {
      medium: {
        difficulty: 'medium',
        level: 7,
        label: `${DIFFICULTY_META.medium.nameEn} Lv.7`,
        zhName: DIFFICULTY_META.medium.nameZh,
        notes: HYPER_BREAK_NOTES.medium,
      },
      hard: {
        difficulty: 'hard',
        level: 9,
        label: `${DIFFICULTY_META.hard.nameEn} Lv.9`,
        zhName: DIFFICULTY_META.hard.nameZh,
        notes: HYPER_BREAK_NOTES.hard,
      },
      master: {
        difficulty: 'master',
        level: 11,
        label: `${DIFFICULTY_META.master.nameEn} Lv.11`,
        zhName: DIFFICULTY_META.master.nameZh,
        notes: HYPER_BREAK_NOTES.master,
      },
      extreme: {
        difficulty: 'extreme',
        level: 14,
        label: `${DIFFICULTY_META.extreme.nameEn} Lv.14`,
        zhName: DIFFICULTY_META.extreme.nameZh,
        notes: HYPER_BREAK_NOTES.extreme,
      },
    },
  },
  sky_overdrive: {
    id: 'sky_overdrive',
    title: '星穹超載',
    subtitleEn: 'SKY OVERDRIVE',
    genre: '高能合成音',
    bpm: 176,
    totalBeats: 88,
    style: 'synth_finale',
    audioPath: 'assets/audio/song_sky_overdrive.mp3',
    coverPath: 'assets/backgrounds/bg_skytower.png',
    previewStartSec: 10,
    previewDurationSec: 12,
    storyDefaultDifficulty: 'hard',
    charts: SKY_OVERDRIVE_CHARTS,
  },
  rock_gay_anthem: {
    id: 'rock_gay_anthem',
    title: '我是Gay搖滾宣言',
    subtitleEn: 'I AM GAY SPEED METAL',
    genre: '極速旋律金屬',
    bpm: 185,
    totalBeats: 232,
    style: 'neo_rock',
    audioPath: 'assets/audio/song_rock_gay_anthem.mp3',
    coverPath: 'assets/backgrounds/bg_bear_club.png',
    previewStartSec: 20.76,
    previewDurationSec: 10.38,
    noLoop: true,
    storyDefaultDifficulty: 'medium',
    charts: {
      medium: {
        difficulty: 'medium',
        level: 7,
        label: `${DIFFICULTY_META.medium.nameEn} Lv.7`,
        zhName: DIFFICULTY_META.medium.nameZh,
        notes: GAY_ROCK_ANTHEM_NOTES.medium,
      },
      hard: {
        difficulty: 'hard',
        level: 9,
        label: `${DIFFICULTY_META.hard.nameEn} Lv.9`,
        zhName: DIFFICULTY_META.hard.nameZh,
        notes: GAY_ROCK_ANTHEM_NOTES.hard,
      },
      master: {
        difficulty: 'master',
        level: 11,
        label: `${DIFFICULTY_META.master.nameEn} Lv.11`,
        zhName: DIFFICULTY_META.master.nameZh,
        notes: GAY_ROCK_ANTHEM_NOTES.master,
      },
      extreme: {
        difficulty: 'extreme',
        level: 14,
        label: `${DIFFICULTY_META.extreme.nameEn} Lv.14`,
        zhName: DIFFICULTY_META.extreme.nameZh,
        notes: GAY_ROCK_ANTHEM_NOTES.extreme,
      },
    },
  },
  super_mega_gay: {
    id: 'super_mega_gay',
    title: '超絕Mega Gay',
    subtitleEn: 'SUPER MEGA GAY',
    genre: '放克電音',
    bpm: 106,
    totalBeats: 304,
    style: 'neon_electro',
    audioPath: 'assets/audio/song_super_mega_gay.mp3',
    coverPath: 'assets/backgrounds/bg_arcade.png',
    previewStartSec: 43.08,
    previewDurationSec: 13.58,
    noLoop: true,
    storyDefaultDifficulty: 'medium',
    charts: {
      medium: {
        difficulty: 'medium',
        level: 6,
        label: `${DIFFICULTY_META.medium.nameEn} Lv.6`,
        zhName: DIFFICULTY_META.medium.nameZh,
        notes: SUPER_MEGA_GAY_NOTES.medium,
      },
      hard: {
        difficulty: 'hard',
        level: 8,
        label: `${DIFFICULTY_META.hard.nameEn} Lv.8`,
        zhName: DIFFICULTY_META.hard.nameZh,
        notes: SUPER_MEGA_GAY_NOTES.hard,
      },
      master: {
        difficulty: 'master',
        level: 10,
        label: `${DIFFICULTY_META.master.nameEn} Lv.10`,
        zhName: DIFFICULTY_META.master.nameZh,
        notes: SUPER_MEGA_GAY_NOTES.master,
      },
      extreme: {
        difficulty: 'extreme',
        level: 13,
        label: `${DIFFICULTY_META.extreme.nameEn} Lv.13`,
        zhName: DIFFICULTY_META.extreme.nameZh,
        notes: SUPER_MEGA_GAY_NOTES.extreme,
      },
    },
  },
  i_aint_gay: {
    id: 'i_aint_gay',
    title: '我才不是Gay',
    subtitleEn: "I AIN'T GAY",
    genre: '重低音陷阱搖滾',
    bpm: 162,
    totalBeats: 336,
    style: 'speedcore',
    audioPath: 'assets/audio/song_i_aint_gay.mp3',
    coverPath: 'assets/backgrounds/bg_livehouse.png',
    previewStartSec: 35.65,
    previewDurationSec: 11.85,
    noLoop: true,
    storyDefaultDifficulty: 'medium',
    charts: {
      medium: {
        difficulty: 'medium',
        level: 7,
        label: `${DIFFICULTY_META.medium.nameEn} Lv.7`,
        zhName: DIFFICULTY_META.medium.nameZh,
        notes: I_AINT_GAY_NOTES.medium,
      },
      hard: {
        difficulty: 'hard',
        level: 9,
        label: `${DIFFICULTY_META.hard.nameEn} Lv.9`,
        zhName: DIFFICULTY_META.hard.nameZh,
        notes: I_AINT_GAY_NOTES.hard,
      },
      master: {
        difficulty: 'master',
        level: 11,
        label: `${DIFFICULTY_META.master.nameEn} Lv.11`,
        zhName: DIFFICULTY_META.master.nameZh,
        notes: I_AINT_GAY_NOTES.master,
      },
      extreme: {
        difficulty: 'extreme',
        level: 13,
        label: `${DIFFICULTY_META.extreme.nameEn} Lv.13`,
        zhName: DIFFICULTY_META.extreme.nameZh,
        notes: I_AINT_GAY_NOTES.extreme,
      },
    },
  },
  im_gay: {
    id: 'im_gay',
    title: '我就是Gay',
    subtitleEn: "I'M GAY",
    genre: '極速舞曲搖滾',
    bpm: 183.54,
    totalBeats: 388,
    style: 'synth_finale',
    audioPath: 'assets/audio/song_im_gay.mp3',
    coverPath: 'assets/backgrounds/bg_skytower.png',
    previewStartSec: 30.11,
    previewDurationSec: 10.46,
    noLoop: true,
    storyDefaultDifficulty: 'medium',
    charts: {
      medium: {
        difficulty: 'medium',
        level: 7,
        label: `${DIFFICULTY_META.medium.nameEn} Lv.7`,
        zhName: DIFFICULTY_META.medium.nameZh,
        notes: IM_GAY_NOTES.medium,
      },
      hard: {
        difficulty: 'hard',
        level: 9,
        label: `${DIFFICULTY_META.hard.nameEn} Lv.9`,
        zhName: DIFFICULTY_META.hard.nameZh,
        notes: IM_GAY_NOTES.hard,
      },
      master: {
        difficulty: 'master',
        level: 11,
        label: `${DIFFICULTY_META.master.nameEn} Lv.11`,
        zhName: DIFFICULTY_META.master.nameZh,
        notes: IM_GAY_NOTES.master,
      },
      extreme: {
        difficulty: 'extreme',
        level: 14,
        label: `${DIFFICULTY_META.extreme.nameEn} Lv.14`,
        zhName: DIFFICULTY_META.extreme.nameZh,
        notes: IM_GAY_NOTES.extreme,
      },
    },
    additionalCharts: Object.fromEntries(
      IM_GAY_LEVEL_ORDER.map((difficulty) => {
        const level = Number(difficulty.slice(2));
        return [
          difficulty,
          {
            difficulty,
            level,
            label: `Lv.${level}`,
            zhName: `第 ${level} 級`,
            notes: IM_GAY_LEVEL_NOTES[difficulty],
          },
        ];
      })
    ) as Record<LevelDifficultyId, DifficultyChartSpec>,
  },
};

export const SONG_LIST: SongDef[] = [
  SONGS.neon_pulse,
  SONGS.crimson_shamisen,
  SONGS.hyper_break,
  SONGS.sky_overdrive,
  SONGS.rock_gay_anthem,
  SONGS.super_mega_gay,
  SONGS.i_aint_gay,
  SONGS.im_gay,
];

export function getSongChart(songId: string, difficulty?: ChartDifficultyId): SongChart {
  const song = SONGS[songId] ?? SONGS.neon_pulse;
  const requestedSpec = difficulty?.startsWith('lv')
    ? song.additionalCharts?.[difficulty as LevelDifficultyId]
    : difficulty
      ? song.charts[difficulty as DifficultyId]
      : undefined;
  const spec = requestedSpec ?? song.charts[song.storyDefaultDifficulty];
  const difficultyLabel = spec.difficulty.startsWith('lv')
    ? spec.label
    : `${spec.zhName} ${spec.label}`;
  return {
    id: song.id,
    title: song.title,
    genre: song.genre,
    bpm: song.bpm,
    difficulty: spec.difficulty,
    difficultyLevel: spec.level,
    difficultyLabel,
    totalBeats: song.totalBeats,
    style: song.style,
    audioPath: song.audioPath,
    noLoop: song.noLoop,
    notes: spec.notes,
  };
}

export function getChartRecordKey(songId: string, difficulty: ChartDifficultyId): string {
  return `${songId}:${difficulty}`;
}
