import { DifficultyChartSpec, DifficultyId } from '../types';
import { makeDiffSpec } from './chartBuilder';

export const NEON_PULSE_CHARTS: Record<DifficultyId, DifficultyChartSpec> = {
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
};
