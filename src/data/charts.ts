import { ChartNote, DifficultyChartSpec, DifficultyId, NoteType, SongChart, SongDef } from '../types';
import { GAY_ROCK_ANTHEM_NOTES } from './gayRockChart';
import { HYPER_BREAK_NOTES } from './hyperBreakChart';
import { I_AINT_GAY_NOTES } from './iAintGayChart';
import { IM_GAY_NOTES } from './imGayChart';
import { SUPER_MEGA_GAY_NOTES } from './superMegaGayChart';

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

type Lane = 0 | 1 | 2 | 3;

type PhraseStyle =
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

interface PhraseBlock {
  startBeat: number;
  endBeat: number;
  style: PhraseStyle;
  tier: 1 | 2 | 3 | 4; // 1=Medium, 2=Hard, 3=Master, 4=Extreme
  seed: number;
}

export const DIFFICULTY_ORDER: DifficultyId[] = ['medium', 'hard', 'master', 'extreme'];

export const DIFFICULTY_META: Record<
  DifficultyId,
  { id: DifficultyId; nameEn: string; nameZh: string; color: string; shortTag: string }
> = {
  medium: {
    id: 'medium',
    nameEn: 'Medium',
    nameZh: '中等',
    color: '#38e8ff',
    shortTag: 'MED',
  },
  hard: {
    id: 'hard',
    nameEn: 'Hard',
    nameZh: '困難',
    color: '#ffd15c',
    shortTag: 'HRD',
  },
  master: {
    id: 'master',
    nameEn: 'Master',
    nameZh: '大師',
    color: '#ff3e9d',
    shortTag: 'MST',
  },
  extreme: {
    id: 'extreme',
    nameEn: 'Extreme',
    nameZh: '極限',
    color: '#ff5733',
    shortTag: 'EXT',
  },
};

function flickForLane(lane: Lane, bias: number): NoteType {
  if (lane === 0) return bias % 3 === 0 ? 'flick_up' : 'flick_left';
  if (lane === 3) return bias % 3 === 0 ? 'flick_up' : 'flick_right';
  return bias % 3 === 0 ? 'flick_left' : bias % 3 === 1 ? 'flick_right' : 'flick_up';
}

function mirrorLane(lane: Lane, flip: boolean): Lane {
  return (flip ? 3 - lane : lane) as Lane;
}

/**
 * Musical phrase-based chart builder.
 * Produces dynamic, non-uniform rhythm patterns with:
 * - Syncopated dotted-8th / 16th grooves
 * - Dense 16th-note bursts & streams contrasted with intentional breathing room
 * - True triplet runs (1/3 & 2/3 beat subdivisions) for rhythmic feel shifts
 * - Same-lane double-taps / mini-jacks
 * - Staircases, alternating trills, and hold notes paired with counter-melodies
 */
function buildChartNotes(totalBeats: number, blocks: PhraseBlock[]): ChartNote[] {
  const notes: ChartNote[] = [];
  let nextId = 1;
  // Track when each lane becomes free to prevent impossible overlaps while still permitting intentional 16th jacks
  const laneBusyUntil = [-10, -10, -10, -10];

  const canPlace = (lane: Lane, beat: number, minGap = 0.2): boolean => {
    return beat >= laneBusyUntil[lane] + minGap - 1e-4;
  };

  const addTap = (lane: Lane, beat: number, type: NoteType = 'tap', minGap = 0.2): boolean => {
    if (beat < 1.5 || beat >= totalBeats - 1.25) return false;
    if (!canPlace(lane, beat, minGap)) return false;
    notes.push({ id: nextId++, lane, beat: Math.round(beat * 1000) / 1000, type });
    laneBusyUntil[lane] = beat;
    return true;
  };

  const addChord = (l1: Lane, l2: Lane, beat: number, t1: NoteType = 'tap', t2: NoteType = 'tap', minGap = 0.2): void => {
    addTap(l1, beat, t1, minGap);
    if (l2 !== l1) addTap(l2, beat, t2, minGap);
  };

  const addHold = (lane: Lane, beat: number, duration: number, minGap = 0.2): boolean => {
    const endBeat = beat + duration;
    if (beat < 1.5 || endBeat >= totalBeats - 1.0) return false;
    if (!canPlace(lane, beat, minGap)) return false;
    notes.push({
      id: nextId++,
      lane,
      beat: Math.round(beat * 1000) / 1000,
      endBeat: Math.round(endBeat * 1000) / 1000,
      type: 'hold',
    });
    laneBusyUntil[lane] = endBeat + 0.16;
    return true;
  };

  for (const blk of blocks) {
    let b = blk.startBeat;
    let phraseIdx = 0;

    while (b < blk.endBeat && b < totalBeats - 1.5) {
      const rem = Math.min(blk.endBeat, totalBeats - 1.25) - b;
      if (rem < 1.0) break;

      const h = (blk.seed * 41 + phraseIdx * 29 + Math.round(b * 4)) % 101;
      const flip = (phraseIdx + blk.seed) % 2 === 1;
      const L = (lane: Lane): Lane => mirrorLane(lane, flip);
      const tier = blk.tier;

      switch (blk.style) {
        case 'intro_breathe': {
          // Dramatic sparse intro with breathing room, dotted rhythms, and a crisp pickup burst
          // 4-beat phrase
          if (rem >= 4) {
            addChord(L(0), L(3), b, 'tap', 'tap');
            // Intentional 1.25-beat rest!
            addTap(L(1), b + 1.25, 'tap');
            addTap(L(2), b + 1.5, 'tap');
            if (tier >= 2) addTap(L(3), b + 1.75, flickForLane(L(3), h));
            // Rest until beat 2.5
            addHold(L(0), b + 2.5, 1.0);
            if (tier >= 2) {
              addTap(L(2), b + 3.0, 'tap');
              addTap(L(3), b + 3.25, 'tap');
              addTap(L(1), b + 3.5, flickForLane(L(1), h));
            } else {
              addTap(L(3), b + 3.5, flickForLane(L(3), h));
            }
            b += 4;
          } else {
            addTap(L(0), b, 'tap');
            addTap(L(2), b + 0.75, 'tap');
            addTap(L(3), b + 1.25, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'synco_groove': {
          // Funky syncopated dotted-8th + 16th phrasing (0, 0.75, 1.5, 1.75, rest, 2.5, 3.0, 3.25, 3.75)
          if (rem >= 4) {
            addTap(L(0), b, 'tap');
            if (tier >= 3) addTap(L(3), b, 'tap');
            addTap(L(2), b + 0.75, 'tap');
            addTap(L(1), b + 1.5, 'tap');
            addTap(L(3), b + 1.75, tier >= 2 ? flickForLane(L(3), h) : 'tap');
            // 0.75-beat breathing pocket before off-beat groove resumes
            addTap(L(2), b + 2.5, 'tap');
            if (tier >= 2) addTap(L(0), b + 2.75, 'tap');
            addTap(L(1), b + 3.25, 'tap');
            if (tier >= 3) {
              addTap(L(2), b + 3.5, 'tap');
              addChord(L(0), L(3), b + 3.75, 'flick_left', 'flick_right');
            } else {
              addTap(L(3), b + 3.5, flickForLane(L(3), h));
            }
            b += 4;
          } else {
            addTap(L(0), b, 'tap');
            addTap(L(2), b + 0.75, 'tap');
            addTap(L(1), b + 1.25, 'tap');
            addTap(L(3), b + 1.5, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'burst_rest': {
          // High-contrast 16th-note burst followed by crisp breathing room, then chord/flick punctuation
          if (rem >= 4) {
            const burstLen = tier === 1 ? 4 : tier === 2 ? 5 : 7;
            const seq: Lane[] =
              h % 2 === 0 ? [0, 1, 2, 3, 2, 1, 0] : [1, 2, 0, 3, 2, 1, 3];
            for (let k = 0; k < burstLen; k++) {
              const l = L(seq[k]);
              const isEndFlick = k === burstLen - 1 && tier >= 2;
              addTap(l, b + k * 0.25, isEndFlick ? flickForLane(l, h) : 'tap');
              if (tier >= 3 && k === 0) {
                addTap(L(((seq[k] + 2) % 4) as Lane), b, 'tap');
              }
            }
            // Intentional rest after burst so the burst feels explosive!
            const resumeBeat = b + 2.25;
            addChord(L(0), L(2), resumeBeat, 'tap', 'tap');
            if (tier >= 2) {
              // Quick 2-note 16th echo + flick
              addTap(L(1), b + 3.0, 'tap');
              addTap(L(3), b + 3.25, 'tap');
              addTap(L(2), b + 3.5, flickForLane(L(2), h));
            } else {
              addTap(L(3), b + 3.25, flickForLane(L(3), h));
            }
            b += 4;
          } else {
            const seq: Lane[] = [0, 1, 2, 3];
            for (let k = 0; k < 4; k++) {
              addTap(L(seq[k]), b + k * 0.25, k === 3 ? flickForLane(L(seq[k]), h) : 'tap');
            }
            b += 2;
          }
          break;
        }

        case 'triplet_cascade': {
          // True 8th-note triplets (1/3 beat) & quarter-note triplets (2/3 beat) — distinct tempo-feel shift!
          if (rem >= 4) {
            // Beat 0..2: 6-note triplet cascade (or 3-note quarter-triplet on Medium)
            if (tier === 1) {
              const lanes: Lane[] = [0, 1, 2, 3];
              addTap(L(lanes[0]), b, 'tap');
              addTap(L(lanes[1]), b + 0.667, 'tap');
              addTap(L(lanes[2]), b + 1.333, 'tap');
              addTap(L(lanes[3]), b + 2.0, flickForLane(L(lanes[3]), h));
              // Quick 16th pickup at end of bar
              addTap(L(2), b + 3.0, 'tap');
              addTap(L(1), b + 3.25, 'tap');
              addTap(L(0), b + 3.5, 'tap');
            } else {
              const tripSeq: Lane[] =
                h % 2 === 0 ? [0, 1, 2, 3, 2, 1] : [3, 2, 1, 0, 1, 2];
              for (let k = 0; k < 6; k++) {
                const l = L(tripSeq[k]);
                const t = b + k * (1 / 3);
                addTap(l, t, k === 5 ? flickForLane(l, h) : 'tap', 0.22);
                if (tier >= 3 && (k === 0 || k === 3)) {
                  addTap(L(((tripSeq[k] + 2) % 4) as Lane), t, 'tap', 0.22);
                }
              }
              // 0.667-beat rest -> triplet double punch at beat 2.667..3.667
              if (tier >= 3) {
                addTap(L(0), b + 2.667, 'tap', 0.22);
                addTap(L(2), b + 3.0, 'tap', 0.22);
                addTap(L(1), b + 3.333, 'tap', 0.22);
                addChord(L(0), L(3), b + 3.667, 'flick_left', 'flick_right', 0.22);
              } else {
                addChord(L(0), L(3), b + 2.75, 'tap', 'tap');
                addTap(L(1), b + 3.25, 'tap');
                addTap(L(2), b + 3.5, flickForLane(L(2), h));
              }
            }
            b += 4;
          } else {
            addTap(L(0), b, 'tap');
            addTap(L(1), b + 0.333, 'tap');
            addTap(L(2), b + 0.667, 'tap');
            addTap(L(3), b + 1.0, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'jack_punch': {
          // Punchy same-lane double-taps / mini-jacks alternating with cross-lane accents
          if (rem >= 4) {
            const j1 = L(1);
            const j2 = L(2);
            const gap = tier >= 3 ? 0.25 : 0.333;
            // Double-tap jack on lane j1
            addTap(j1, b, 'tap', 0.18);
            addTap(j1, b + gap, 'tap', 0.18);
            // Opposite chord
            addChord(L(0), L(3), b + 1.0, 'tap', 'tap');
            // Double-tap jack on lane j2
            addTap(j2, b + 1.75, 'tap', 0.18);
            addTap(j2, b + 1.75 + gap, tier >= 2 ? flickForLane(j2, h) : 'tap', 0.18);
            // Brief rest then rapid 3-hit or 4-hit closing rhythm
            if (tier >= 3) {
              addTap(L(0), b + 2.75, 'tap', 0.18);
              addTap(L(0), b + 3.0, 'tap', 0.18);
              addTap(L(3), b + 3.25, 'tap', 0.18);
              addTap(L(3), b + 3.5, flickForLane(L(3), h), 0.18);
            } else {
              addTap(L(0), b + 3.0, 'tap');
              addTap(L(3), b + 3.5, flickForLane(L(3), h));
            }
            b += 4;
          } else {
            addTap(L(1), b, 'tap', 0.18);
            addTap(L(1), b + 0.25, 'tap', 0.18);
            addTap(L(3), b + 1.0, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'hold_poly': {
          // Hold note in one hand paired with syncopated taps / triplets / flicks in the other hand
          if (rem >= 4) {
            const holdL = L(0);
            addHold(holdL, b, 2.0);
            if (tier === 1) {
              addTap(L(2), b + 0.75, 'tap');
              addTap(L(3), b + 1.5, flickForLane(L(3), h));
            } else if (tier === 2) {
              addTap(L(2), b + 0.5, 'tap');
              addTap(L(3), b + 0.75, 'tap');
              addTap(L(1), b + 1.25, 'tap');
              addTap(L(3), b + 1.75, flickForLane(L(3), h));
            } else {
              // Counter-melody 16th + syncopated flicks during hold
              addTap(L(2), b + 0.25, 'tap');
              addTap(L(3), b + 0.5, 'tap');
              addTap(L(1), b + 1.0, 'tap');
              addTap(L(2), b + 1.25, 'tap');
              addTap(L(3), b + 1.5, 'tap');
              addTap(L(2), b + 1.75, flickForLane(L(2), h));
            }
            // Mirror hold on opposite side for beats 2.5..3.75 with breathing gap at 2.0..2.5
            addHold(L(3), b + 2.5, 1.25);
            addTap(L(1), b + 3.0, 'tap');
            if (tier >= 2) addTap(L(0), b + 3.25, 'tap');
            addTap(L(2), b + 3.5, flickForLane(L(2), h));
            b += 4;
          } else {
            addHold(L(0), b, 1.25);
            addTap(L(2), b + 0.5, 'tap');
            addTap(L(3), b + 1.0, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'gallop_rock': {
          // Shamisen / Neo-Rock gallop: DUM... da-DUM | DUM... da-DUM-FLICK!
          if (rem >= 4) {
            // Beat 0, 0.5, 0.75, 1.0 (classic gallop)
            addChord(L(0), L(2), b, 'tap', 'tap');
            addTap(L(1), b + 0.5, 'tap');
            addTap(L(2), b + 0.75, 'tap');
            addTap(L(3), b + 1.0, tier >= 2 ? flickForLane(L(3), h) : 'tap');
            // 0.75-beat dramatic rock rest -> second gallop at 1.75
            addTap(L(0), b + 1.75, 'tap');
            addTap(L(1), b + 2.0, 'tap');
            addChord(L(2), L(3), b + 2.5, 'tap', 'tap');
            if (tier >= 3) {
              // Fast 16th shamisen flourish into next measure
              addTap(L(1), b + 3.0, 'tap');
              addTap(L(2), b + 3.25, 'tap');
              addTap(L(1), b + 3.5, 'tap');
              addTap(L(0), b + 3.75, flickForLane(L(0), h));
            } else if (tier === 2) {
              addTap(L(1), b + 3.25, 'tap');
              addTap(L(0), b + 3.5, flickForLane(L(0), h));
            } else {
              addTap(L(0), b + 3.5, flickForLane(L(0), h));
            }
            b += 4;
          } else {
            addTap(L(0), b, 'tap');
            addTap(L(1), b + 0.5, 'tap');
            addTap(L(2), b + 0.75, 'tap');
            addTap(L(3), b + 1.25, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'stair_accel': {
          // Accelerating staircase: 0.75 -> 0.5 -> 0.25 -> 0.25 -> 0.25 -> 0.25 -> flick!
          if (rem >= 4) {
            addTap(L(0), b, 'tap');
            addTap(L(1), b + 0.75, 'tap');
            addTap(L(2), b + 1.25, 'tap');
            // Sudden 16th acceleration!
            const run: Lane[] = [3, 2, 1, 0, 1, 2, 3];
            const count = tier === 1 ? 4 : tier === 2 ? 5 : 7;
            for (let k = 0; k < count; k++) {
              const t = b + 1.5 + k * 0.25;
              const l = L(run[k]);
              addTap(l, t, k === count - 1 ? flickForLane(l, h) : 'tap');
              if (tier >= 4 && k === 4) {
                addTap(L(((run[k] + 2) % 4) as Lane), t, 'tap');
              }
            }
            if (tier >= 3) {
              addChord(L(0), L(3), b + 3.5, 'flick_left', 'flick_right');
            }
            b += 4;
          } else {
            const run: Lane[] = [0, 1, 2, 3];
            for (let k = 0; k < 4; k++) {
              addTap(L(run[k]), b + k * 0.25, k === 3 ? flickForLane(L(run[k]), h) : 'tap');
            }
            b += 2;
          }
          break;
        }

        case 'trill_riff': {
          // Two-lane alternating 16th trill punctuated by chord accents and breathing space
          if (rem >= 4) {
            const a = L(1);
            const c = L(2);
            const trillCount = tier === 1 ? 4 : tier === 2 ? 6 : 8;
            for (let k = 0; k < trillCount; k++) {
              const t = b + k * 0.25;
              addTap(k % 2 === 0 ? a : c, t, 'tap');
              if (tier >= 3 && (k === 0 || k === 4)) {
                addTap(k === 0 ? L(0) : L(3), t, 'tap');
              }
            }
            // Crisp flick finisher after trill
            const endT = b + trillCount * 0.25;
            addTap(L(3), endT, flickForLane(L(3), h));
            // Breathing pause, then syncopated double-hit
            if (endT + 0.75 <= b + 3.5) {
              addHold(L(0), b + 2.75, 0.75);
              addTap(L(2), b + 3.0, 'tap');
              addTap(L(3), b + 3.5, flickForLane(L(3), h));
            }
            b += 4;
          } else {
            for (let k = 0; k < 4; k++) {
              addTap(k % 2 === 0 ? L(1) : L(2), b + k * 0.25, 'tap');
            }
            addTap(L(3), b + 1.25, flickForLane(L(3), h));
            b += 2;
          }
          break;
        }

        case 'climax_stream': {
          // Master/Extreme (Lv.10-13): Dynamic 16th streams + triplet switch + mini-jack + half-beat dropout before double-flick
          if (rem >= 4) {
            const seq: Lane[] =
              h % 2 === 0 ? [0, 2, 1, 3, 2, 0, 1, 3] : [3, 1, 2, 0, 1, 3, 2, 0];
            for (let k = 0; k < 8; k++) {
              const t = b + k * 0.25;
              const l = L(seq[k]);
              addTap(l, t, k === 3 ? flickForLane(l, h) : 'tap', 0.19);
              if (k === 0 || k === 4) {
                addTap(L(((seq[k] + 2) % 4) as Lane), t, 'tap', 0.19);
              }
            }
            // Sudden 0.5-beat dropout! Then triplet-to-double-flick climax
            addTap(L(1), b + 2.5, 'tap', 0.18);
            addTap(L(2), b + 2.833, 'tap', 0.18);
            addTap(L(1), b + 3.167, 'tap', 0.18);
            addChord(L(0), L(3), b + 3.5, 'flick_left', 'flick_right', 0.18);
            b += 4;
          } else {
            const seq: Lane[] = [0, 1, 2, 3, 2, 1];
            for (let k = 0; k < 6; k++) {
              addTap(L(seq[k]), b + k * 0.25, k === 5 ? flickForLane(L(seq[k]), h) : 'tap', 0.19);
            }
            b += 2;
          }
          break;
        }

        case 'extreme_apex': {
          // Extreme Lv.14-15+: High-density handstreams, chord-anchored 16ths, mini-jacks, hold-splits, triplet bursts
          if (rem >= 4) {
            if (phraseIdx % 3 === 0) {
              // Chord-anchored 16th cascade + mini-jack + double-flick
              const seq: Lane[] = [0, 1, 2, 3, 2, 1, 0, 2, 3, 1];
              for (let k = 0; k < 8; k++) {
                const t = b + k * 0.25;
                const l = L(seq[k]);
                addTap(l, t, k === 7 ? flickForLane(l, h) : 'tap', 0.18);
                if (k === 0 || k === 2 || k === 4 || k === 6) {
                  addTap(L(((seq[k] + 2) % 4) as Lane), t, 'tap', 0.18);
                }
              }
              // Brief 0.25 beat breath -> rapid jack + double flick
              addTap(L(1), b + 2.5, 'tap', 0.18);
              addTap(L(1), b + 2.75, 'tap', 0.18);
              addTap(L(2), b + 3.0, 'tap', 0.18);
              addTap(L(2), b + 3.25, 'tap', 0.18);
              addChord(L(0), L(3), b + 3.5, 'flick_left', 'flick_right', 0.18);
            } else if (phraseIdx % 3 === 1) {
              // Hold-split with 16th counter-stream + triplet burst!
              addHold(L(0), b, 1.5, 0.18);
              const sub: Lane[] = [2, 3, 1, 2, 3, 2];
              for (let k = 0; k < sub.length; k++) {
                addTap(L(sub[k]), b + 0.25 + k * 0.25, k === sub.length - 1 ? flickForLane(L(sub[k]), h) : 'tap', 0.18);
              }
              // Triplet burst across all 4 lanes at beats 2.0..3.667
              const trip: Lane[] = [0, 2, 1, 3, 2, 0];
              for (let k = 0; k < 6; k++) {
                const t = b + 2.0 + k * (1 / 3);
                addTap(L(trip[k]), t, k === 5 ? flickForLane(L(trip[k]), h) : 'tap', 0.18);
                if (k === 0 || k === 3) addTap(L(((trip[k] + 2) % 4) as Lane), t, 'tap', 0.18);
              }
            } else {
              // Relentless alternating staircase + jump-trill + explosive double-flick
              const seq: Lane[] = [0, 1, 2, 3, 1, 2, 0, 3, 2, 1, 3, 0];
              for (let k = 0; k < 12; k++) {
                const t = b + k * 0.25;
                const l = L(seq[k]);
                addTap(l, t, k === 5 || k === 11 ? flickForLane(l, h + k) : 'tap', 0.18);
                if (k === 0 || k === 4 || k === 8) {
                  addTap(L(((seq[k] + 2) % 4) as Lane), t, 'tap', 0.18);
                }
              }
              // 0.5-beat dramatic drop -> double-flick punch
              addChord(L(0), L(3), b + 3.5, 'flick_left', 'flick_right', 0.18);
            }
            b += 4;
          } else {
            const seq: Lane[] = [0, 2, 1, 3, 2, 0];
            for (let k = 0; k < 6; k++) {
              addTap(L(seq[k]), b + k * 0.25, k === 5 ? flickForLane(L(seq[k]), h) : 'tap', 0.18);
            }
            b += 2;
          }
          break;
        }
      }

      phraseIdx++;
    }
  }

  return notes.sort((a, b) => a.beat - b.beat || a.lane - b.lane);
}

function makeDiffSpec(
  difficulty: DifficultyId,
  level: number,
  totalBeats: number,
  blocks: PhraseBlock[]
): DifficultyChartSpec {
  const meta = DIFFICULTY_META[difficulty];
  return {
    difficulty,
    level,
    label: `${meta.nameEn} Lv.${level}`,
    zhName: meta.nameZh,
    notes: buildChartNotes(totalBeats, blocks),
  };
}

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
    charts: {
      medium: makeDiffSpec('medium', 6, 64, [
        { startBeat: 2, endBeat: 10, style: 'intro_breathe', tier: 1, seed: 1 },
        { startBeat: 10, endBeat: 26, style: 'synco_groove', tier: 1, seed: 3 },
        { startBeat: 26, endBeat: 34, style: 'hold_poly', tier: 1, seed: 5 },
        { startBeat: 34, endBeat: 46, style: 'burst_rest', tier: 1, seed: 7 },
        { startBeat: 46, endBeat: 54, style: 'triplet_cascade', tier: 1, seed: 9 },
        { startBeat: 54, endBeat: 62, style: 'stair_accel', tier: 1, seed: 11 },
      ]),
      hard: makeDiffSpec('hard', 8, 64, [
        { startBeat: 2, endBeat: 10, style: 'intro_breathe', tier: 2, seed: 2 },
        { startBeat: 10, endBeat: 22, style: 'synco_groove', tier: 2, seed: 4 },
        { startBeat: 22, endBeat: 30, style: 'hold_poly', tier: 2, seed: 6 },
        { startBeat: 30, endBeat: 42, style: 'burst_rest', tier: 2, seed: 8 },
        { startBeat: 42, endBeat: 50, style: 'jack_punch', tier: 2, seed: 10 },
        { startBeat: 50, endBeat: 62, style: 'stair_accel', tier: 2, seed: 12 },
      ]),
      master: makeDiffSpec('master', 9, 64, [
        { startBeat: 2, endBeat: 10, style: 'synco_groove', tier: 3, seed: 3 },
        { startBeat: 10, endBeat: 22, style: 'burst_rest', tier: 3, seed: 5 },
        { startBeat: 22, endBeat: 30, style: 'hold_poly', tier: 3, seed: 7 },
        { startBeat: 30, endBeat: 42, style: 'triplet_cascade', tier: 3, seed: 9 },
        { startBeat: 42, endBeat: 50, style: 'jack_punch', tier: 3, seed: 11 },
        { startBeat: 50, endBeat: 62, style: 'climax_stream', tier: 3, seed: 13 },
      ]),
      extreme: makeDiffSpec('extreme', 11, 64, [
        { startBeat: 2, endBeat: 14, style: 'burst_rest', tier: 4, seed: 4 },
        { startBeat: 14, endBeat: 26, style: 'hold_poly', tier: 4, seed: 6 },
        { startBeat: 26, endBeat: 38, style: 'triplet_cascade', tier: 4, seed: 8 },
        { startBeat: 38, endBeat: 50, style: 'climax_stream', tier: 4, seed: 10 },
        { startBeat: 50, endBeat: 62, style: 'extreme_apex', tier: 4, seed: 14 },
      ]),
    },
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
    charts: {
      medium: makeDiffSpec('medium', 6, 72, [
        { startBeat: 2, endBeat: 10, style: 'intro_breathe', tier: 1, seed: 2 },
        { startBeat: 10, endBeat: 26, style: 'gallop_rock', tier: 1, seed: 5 },
        { startBeat: 26, endBeat: 38, style: 'hold_poly', tier: 1, seed: 8 },
        { startBeat: 38, endBeat: 50, style: 'trill_riff', tier: 1, seed: 11 },
        { startBeat: 50, endBeat: 58, style: 'triplet_cascade', tier: 1, seed: 14 },
        { startBeat: 58, endBeat: 70, style: 'gallop_rock', tier: 1, seed: 17 },
      ]),
      hard: makeDiffSpec('hard', 8, 72, [
        { startBeat: 2, endBeat: 10, style: 'intro_breathe', tier: 2, seed: 3 },
        { startBeat: 10, endBeat: 26, style: 'gallop_rock', tier: 2, seed: 6 },
        { startBeat: 26, endBeat: 38, style: 'trill_riff', tier: 2, seed: 9 },
        { startBeat: 38, endBeat: 46, style: 'hold_poly', tier: 2, seed: 12 },
        { startBeat: 46, endBeat: 58, style: 'triplet_cascade', tier: 2, seed: 15 },
        { startBeat: 58, endBeat: 70, style: 'stair_accel', tier: 2, seed: 18 },
      ]),
      master: makeDiffSpec('master', 10, 72, [
        { startBeat: 2, endBeat: 14, style: 'gallop_rock', tier: 3, seed: 4 },
        { startBeat: 14, endBeat: 26, style: 'trill_riff', tier: 3, seed: 7 },
        { startBeat: 26, endBeat: 38, style: 'jack_punch', tier: 3, seed: 10 },
        { startBeat: 38, endBeat: 50, style: 'triplet_cascade', tier: 3, seed: 13 },
        { startBeat: 50, endBeat: 58, style: 'hold_poly', tier: 3, seed: 16 },
        { startBeat: 58, endBeat: 70, style: 'climax_stream', tier: 3, seed: 19 },
      ]),
      extreme: makeDiffSpec('extreme', 12, 72, [
        { startBeat: 2, endBeat: 14, style: 'trill_riff', tier: 4, seed: 5 },
        { startBeat: 14, endBeat: 26, style: 'gallop_rock', tier: 4, seed: 8 },
        { startBeat: 26, endBeat: 38, style: 'triplet_cascade', tier: 4, seed: 11 },
        { startBeat: 38, endBeat: 54, style: 'climax_stream', tier: 4, seed: 14 },
        { startBeat: 54, endBeat: 70, style: 'extreme_apex', tier: 4, seed: 20 },
      ]),
    },
  },
  hyper_break: {
    id: 'hyper_break',
    title: '極速破界',
    subtitleEn: 'HYPER BREAK',
    genre: '極速核',
    bpm: 172,
    totalBeats: 268, // 268 beats @ 172 BPM = 93.49s exact (full extended track with clean resolving outro)
    style: 'speedcore',
    audioPath: 'assets/audio/song_hyper_break.mp3',
    coverPath: 'assets/backgrounds/bg_livehouse.png',
    previewStartSec: 22.33, // Chorus 1 iconic Hyper Break drop downbeat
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
    charts: {
      medium: makeDiffSpec('medium', 7, 88, [
        { startBeat: 2, endBeat: 10, style: 'intro_breathe', tier: 1, seed: 10 },
        { startBeat: 10, endBeat: 26, style: 'hold_poly', tier: 1, seed: 13 },
        { startBeat: 26, endBeat: 42, style: 'synco_groove', tier: 1, seed: 16 },
        { startBeat: 42, endBeat: 58, style: 'triplet_cascade', tier: 1, seed: 19 },
        { startBeat: 58, endBeat: 74, style: 'burst_rest', tier: 2, seed: 22 },
        { startBeat: 74, endBeat: 86, style: 'stair_accel', tier: 2, seed: 25 },
      ]),
      hard: makeDiffSpec('hard', 9, 88, [
        { startBeat: 2, endBeat: 14, style: 'hold_poly', tier: 2, seed: 11 },
        { startBeat: 14, endBeat: 30, style: 'gallop_rock', tier: 2, seed: 14 },
        { startBeat: 30, endBeat: 46, style: 'triplet_cascade', tier: 2, seed: 17 },
        { startBeat: 46, endBeat: 62, style: 'trill_riff', tier: 2, seed: 20 },
        { startBeat: 62, endBeat: 74, style: 'jack_punch', tier: 3, seed: 23 },
        { startBeat: 74, endBeat: 86, style: 'climax_stream', tier: 3, seed: 26 },
      ]),
      master: makeDiffSpec('master', 10, 88, [
        { startBeat: 2, endBeat: 14, style: 'stair_accel', tier: 3, seed: 12 },
        { startBeat: 14, endBeat: 30, style: 'hold_poly', tier: 3, seed: 15 },
        { startBeat: 30, endBeat: 46, style: 'triplet_cascade', tier: 3, seed: 18 },
        { startBeat: 46, endBeat: 62, style: 'jack_punch', tier: 3, seed: 21 },
        { startBeat: 62, endBeat: 86, style: 'climax_stream', tier: 4, seed: 24 },
      ]),
      extreme: makeDiffSpec('extreme', 15, 88, [
        { startBeat: 2, endBeat: 18, style: 'climax_stream', tier: 4, seed: 16 },
        { startBeat: 18, endBeat: 34, style: 'triplet_cascade', tier: 4, seed: 19 },
        { startBeat: 34, endBeat: 50, style: 'trill_riff', tier: 4, seed: 22 },
        { startBeat: 50, endBeat: 86, style: 'extreme_apex', tier: 4, seed: 29 },
      ]),
    },
  },
  rock_gay_anthem: {
    id: 'rock_gay_anthem',
    title: '我是Gay搖滾宣言',
    subtitleEn: 'I AM GAY SPEED METAL',
    genre: '極速旋律金屬',
    bpm: 185,
    totalBeats: 232, // 232 beats @ 185 BPM = 75.24s exact (fast melodic power metal + clean power chord outro)
    style: 'neo_rock',
    audioPath: 'assets/audio/song_rock_gay_anthem.mp3',
    coverPath: 'assets/backgrounds/bg_bear_club.png',
    previewStartSec: 20.76, // Chorus 1 drop ("我是gay！我是gay！聽的人是gay！不聽也是gay！")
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
    totalBeats: 304, // 304 beats @ 106 BPM = 172.08s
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
    totalBeats: 336, // 336 beats @ 162 BPM = 124.44s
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
    totalBeats: 388, // 388 beats @ 183.54 BPM = 126.84s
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

export function getSongChart(songId: string, difficulty?: DifficultyId): SongChart {
  const song = SONGS[songId] ?? SONGS.neon_pulse;
  const diff: DifficultyId = difficulty && song.charts[difficulty] ? difficulty : song.storyDefaultDifficulty;
  const spec = song.charts[diff];
  return {
    id: song.id,
    title: song.title,
    genre: song.genre,
    bpm: song.bpm,
    difficulty: spec.difficulty,
    difficultyLevel: spec.level,
    difficultyLabel: `${spec.zhName} ${spec.label}`,
    totalBeats: song.totalBeats,
    style: song.style,
    audioPath: song.audioPath,
    noLoop: song.noLoop,
    notes: spec.notes,
  };
}

export function getChartRecordKey(songId: string, difficulty: DifficultyId): string {
  return `${songId}:${difficulty}`;
}
