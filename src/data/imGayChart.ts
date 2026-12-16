import { ChartNote, DifficultyId, LevelDifficultyId, NoteType } from '../types';

/**
 * Hand-built chart generator for "I'm Gay".
 *
 * The event map below was derived from onset-strength measurements of the
 * original recording, snapped to a 16th-note grid at 183.54 BPM. It is not
 * derived from any pre-existing chart. Each difficulty gets its own event
 * selection, lane routing, density and articulation rules.
 */
export const IM_GAY_LEVEL_ORDER: LevelDifficultyId[] = [
  'lv6', 'lv7', 'lv8', 'lv9', 'lv10',
  'lv11', 'lv12', 'lv13', 'lv14', 'lv15',
];

const TOTAL_BEATS = 388;
const BPM = 183.54;
const SECONDS_PER_BEAT = 60 / BPM;
const AUDIO_PHASE_SECONDS = 0.19;
const PHASE_BEAT = AUDIO_PHASE_SECONDS / SECONDS_PER_BEAT;
const TICKS_PER_BEAT = 4;
const TICK_COUNT = TOTAL_BEATS * TICKS_PER_BEAT;
const MIN_PLAY_BEAT = 1.5;
const MAX_PLAY_BEAT = TOTAL_BEATS - 1.0;

/** Four score levels per character: 0..f maps to quantized local onset strength. */
const AUDIO_ONSET_GRID = '00f02050f100f020e0e010f000f0f01122006020b020f020f0f010e010f0f01021006020d000f000f0f000f020e0f02042005030a000f010f0f200e000f0f167f101a210e010f300f030e06240b0f1e0b100f000f070d130f000a082f00470f0a000a000f020f000f011d0d2f0026070e0503031f000f050f0525003f0014090000020007000f000f403e0f1f00250c161202010f100f300f3036100f40132c064bb90200036f107ff8e0827f9fff0060f50f01008000701050300000c0101005dcfc8200a90d0034f1091037f203f0f0f000f000f100c08ff070e804f0007e00ffab0100d00000e0f0f02003f00080505000f0f03708a030c590cfb24ff031022c02000001f0206063e040f079f0f0f010f090e080f063f700f000e032f0a4c0b160408001f03230a0f0f5d09163fe00f1070300c040f030f030f000f050e070f008f000f01a0381f06030a0f00d01d1f000c400a00e0050f0400001f4735e411160f00090025040f0522050d070f060f040f21040e0f080e5f091f37060f000f8520000f01300d0c00020d0f0290040f0008009100f3140f3c0fa749ef7f8469850f0004600f000c76bf50100f090d15024f0008000f000d0d037f1f440f0c0f00072004030b000f040108ff062f021d361d190f090f080f0f89440f06000646203f020d000c071f1607041f090f140e05040d080c0f000f0f020c0f080f029f3760300e0008000f000c000f0007300f020c041f00395a2f08fb58e087f82831045d1008000f100f130f10090b0f876f00ce050c0f0f0e0e090c090c0d0f0100000f530f0020181f0037060f0080002f000f010f05800b3f0314322f17603c350602050a0128130b25050a2f0625050f090b06070f0f051f0f050f0f000f005f6670000f000b000f0009040f040c020f003f000f000b0a1f0c548155a5959eb48ebf000000000000000f101010010110021d010a012c030f0f009f305fdf0fff00f20009060d085e060f475f016a000a000e094b070f0f7f070b150f010e010d0470000f080f680f030f0f0f060a050900040ffa020c2dae020a0d1e022f054eaff50070060002';

type Lane = 0 | 1 | 2 | 3;

interface AudioEvent {
  tick: number;
  score: number;
  extra: boolean;
}

interface PendingNote {
  lane: Lane;
  beat: number;
  endBeat?: number;
  type: NoteType;
}

const LANE_MOTIFS: Lane[][] = [
  [0, 1, 2, 3, 2, 1, 0, 2, 3, 2, 1, 0, 1, 2, 3, 1],
  [3, 2, 1, 0, 1, 2, 3, 1, 0, 1, 2, 3, 2, 1, 0, 2],
  [0, 2, 1, 3, 0, 1, 2, 3, 1, 3, 2, 0, 2, 1, 3, 0],
  [3, 1, 2, 0, 3, 2, 1, 0, 2, 0, 1, 3, 1, 2, 0, 3],
];

function scoreAt(tick: number): number {
  if (tick < 0 || tick >= TICK_COUNT) return 0;
  return Number.parseInt(AUDIO_ONSET_GRID[tick], 16);
}

function roundBeat(beat: number): number {
  return Math.round(beat * 1000) / 1000;
}

function flickForLane(lane: Lane, seed: number): NoteType {
  if (lane === 0) return seed % 3 === 0 ? 'flick_up' : 'flick_left';
  if (lane === 3) return seed % 3 === 0 ? 'flick_up' : 'flick_right';
  return seed % 3 === 0 ? 'flick_left' : seed % 3 === 1 ? 'flick_right' : 'flick_up';
}

function buildAudioEvents(level: number): AudioEvent[] {
  const threshold = 12 - (level - 6);
  const primary: AudioEvent[] = [];

  for (let tick = 0; tick < TICK_COUNT; tick++) {
    const beat = PHASE_BEAT + tick / TICKS_PER_BEAT;
    if (beat < MIN_PLAY_BEAT || beat >= MAX_PLAY_BEAT) continue;

    const score = scoreAt(tick);
    const left = scoreAt(tick - 1);
    const right = scoreAt(tick + 1);

    // Keep one onset per local peak, with deterministic tie-breaking to the left.
    if (score >= threshold && score > left && score >= right) {
      primary.push({ tick, score, extra: false });
    }
  }

  const primaryTicks = new Set(primary.map((event) => event.tick));
  const extras: AudioEvent[] = [];
  const extraPerPhrase = level === 15 ? 8 : Math.max(0, level - 8);

  // Additional subdivisions are selected from real secondary transients,
  // independently for every 16-beat phrase.
  if (extraPerPhrase > 0) {
    for (let start = 0; start < TICK_COUNT; start += 64) {
      const end = Math.min(TICK_COUNT, start + 64);
      const candidates: AudioEvent[] = [];

      for (let tick = start; tick < end; tick++) {
        const beat = PHASE_BEAT + tick / TICKS_PER_BEAT;
        if (beat < MIN_PLAY_BEAT || beat >= MAX_PLAY_BEAT) continue;
        if (scoreAt(tick) < 2 || primaryTicks.has(tick)) continue;

        const separationFromPrimary = level >= 13 ? 0 : 1;
        let nearPrimary = false;
        for (const event of primary) {
          if (event.tick >= start && event.tick < end &&
              Math.abs(event.tick - tick) <= separationFromPrimary) {
            nearPrimary = true;
            break;
          }
        }
        if (!nearPrimary) candidates.push({ tick, score: scoreAt(tick), extra: true });
      }

      candidates.sort((a, b) =>
        (b.score - a.score) ||
        (((a.tick * 7 + level * 13) % 31) - ((b.tick * 7 + level * 13) % 31)) ||
        (Number(a.tick % 4 === 0) - Number(b.tick % 4 === 0))
      );

      const selected: AudioEvent[] = [];
      const minTickGap = level >= 13 ? 1 : 2;
      for (const candidate of candidates) {
        if (selected.every((event) => Math.abs(event.tick - candidate.tick) >= minTickGap)) {
          selected.push(candidate);
          if (selected.length >= extraPerPhrase) break;
        }
      }
      extras.push(...selected);
    }
  }

  return [...primary, ...extras].sort((a, b) => a.tick - b.tick);
}

function generateLevel(level: number): ChartNote[] {
  const events = buildAudioEvents(level);
  const laneBusyUntil = [-99, -99, -99, -99];
  const pending: PendingNote[] = [];
  const minLaneGap = level >= 13 ? 0.12 : 0.22;
  const chordChance = (level - 5) * 0.035;
  const flickChance = Math.max(0, (level - 7) * 0.02);
  const holdChance = Math.max(0, (level - 7) * 0.007);

  for (const event of events) {
    const beat = PHASE_BEAT + event.tick / TICKS_PER_BEAT;
    if (beat < MIN_PLAY_BEAT || beat >= MAX_PLAY_BEAT) continue;

    const phrase = Math.floor(beat / 16);
    const motif = LANE_MOTIFS[phrase % LANE_MOTIFS.length];
    const motifStep = Math.floor(event.tick / 2);
    let lane = motif[(motifStep + phrase * 3 + level) % motif.length];

    // Keep difficult repetitions readable by routing to a free adjacent lane.
    const laneOptions: Lane[] = [
      lane,
      ((lane + 1) % 4) as Lane,
      ((lane + 2) % 4) as Lane,
      ((lane + 3) % 4) as Lane,
    ];
    const freeLane = laneOptions.find((candidate) =>
      beat >= laneBusyUntil[candidate] + minLaneGap
    );
    if (freeLane === undefined) continue;
    lane = freeLane;

    const seed = (event.tick * 37 + level * 101 + phrase * 17 + event.score * 11) % 1000;
    let holdDuration = 0;

    if (!event.extra && level >= 8 && event.score >= 12 &&
        seed / 1000 < holdChance) {
      holdDuration = 1.25 + (Math.floor(seed / 7) % 4) * 0.25;
    }

    const isFlick = holdDuration === 0 && !event.extra &&
      event.score >= 10 && seed / 1000 < flickChance;
    const type: NoteType = holdDuration > 0
      ? 'hold'
      : isFlick ? flickForLane(lane, seed) : 'tap';

    const noteBeat = roundBeat(beat);
    pending.push({
      lane,
      beat: noteBeat,
      ...(holdDuration > 0 ? { endBeat: roundBeat(beat + holdDuration) } : {}),
      type,
    });

    laneBusyUntil[lane] = beat + (holdDuration > 0 ? holdDuration + 0.16 : 0);

    // Chords are reserved for strong attacks and structural downbeats.
    const canChord = !event.extra &&
      event.score >= 10 &&
      (event.tick % 4 === 0 || event.score >= 14);
    const chordRoll = ((seed * 13) % 1000) / 1000;
    const adjustedChordChance = chordChance * (event.tick % 16 === 0 ? 1.5 : 1);

    if (canChord && chordRoll < adjustedChordChance) {
      const partner = ((lane + 2 + (seed % 2)) % 4) as Lane;
      if (beat >= laneBusyUntil[partner] + minLaneGap) {
        pending.push({ lane: partner, beat: noteBeat, type: 'tap' });
        laneBusyUntil[partner] = beat;

        if (level >= 13 && event.score >= 14 &&
            event.tick % 16 === 0 && seed % 5 === 0) {
          const thirdLane = ((lane + 3) % 4) as Lane;
          if (beat >= laneBusyUntil[thirdLane] + minLaneGap) {
            pending.push({ lane: thirdLane, beat: noteBeat, type: 'tap' });
            laneBusyUntil[thirdLane] = beat;
          }
        }
      }
    }
  }

  pending.sort((a, b) => (a.beat - b.beat) || (a.lane - b.lane));
  return pending.map((note, index) => ({ id: index + 1, ...note }));
}

export const IM_GAY_LEVEL_NOTES: Record<LevelDifficultyId, ChartNote[]> =
  Object.fromEntries(
    IM_GAY_LEVEL_ORDER.map((difficulty) => [
      difficulty,
      generateLevel(Number(difficulty.slice(2))),
    ])
  ) as Record<LevelDifficultyId, ChartNote[]>;

/** Main song-select difficulties point at independently generated matching levels. */
export const IM_GAY_NOTES: Record<DifficultyId, ChartNote[]> = {
  medium: IM_GAY_LEVEL_NOTES.lv7,
  hard: IM_GAY_LEVEL_NOTES.lv9,
  master: IM_GAY_LEVEL_NOTES.lv11,
  extreme: IM_GAY_LEVEL_NOTES.lv14,
};
