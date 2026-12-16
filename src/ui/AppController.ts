import { AudioEngine, PreviewStatus } from '../audio';
import {
  DIFFICULTY_META,
  DIFFICULTY_ORDER,
  getChartRecordKey,
  getSongChart,
  IM_GAY_LEVEL_ORDER,
  SONG_LIST,
  SONGS,
} from '../data/charts';
import {
  CHARACTER_SPRITES,
  COSTUMES,
  DISTRICTS,
  OUTFITS,
  PLAYABLE_CHARACTERS,
  QUESTS,
  RANDOM_EVENTS,
  TITLES,
  UPGRADES,
} from '../data/world';
import { CircuitMiniGame } from '../minigames/CircuitMiniGame';
import { ParryMiniGame } from '../minigames/ParryMiniGame';
import { DEFAULT_SAVE, loadSaveData, persistSaveData, registerAutoSave } from '../platform';
import { RhythmEngine } from '../rhythm/RhythmEngine';
import {
  CharacterId,
  ChartDifficultyId,
  LevelDifficultyId,
  CostumeDef,
  CostumeId,
  DifficultyId,
  DistrictId,
  ExpressionIndex,
  MiniGameResult,
  MiniGameType,
  OutfitId,
  PlayableCharId,
  QuestDef,
  RandomEventDef,
  RhythmResult,
  SaveData,
  ScreenId,
  TitleDef,
  TitleId,
} from '../types';
import { drawPortraitToCanvas, drawTitleCastShowcase, getResolvedAssetUrl } from './PortraitRenderer';

const RANK_PRIORITY: Record<RhythmResult['rank'], number> = {
  D: 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
};

function getDifficultyTone(difficulty: ChartDifficultyId, level: number): DifficultyId {
  if (
    difficulty === 'medium' ||
    difficulty === 'hard' ||
    difficulty === 'master' ||
    difficulty === 'extreme'
  ) {
    return difficulty;
  }
  if (level <= 7) return 'medium';
  if (level <= 10) return 'hard';
  if (level <= 12) return 'master';
  return 'extreme';
}

export class AppController {
  private audio = new AudioEngine();
  private save: SaveData = structuredClone(DEFAULT_SAVE);
  private screen: ScreenId = 'title';

  // Active gameplay controllers
  private rhythmEngine: RhythmEngine | null = null;
  private activeMiniGame: ParryMiniGame | CircuitMiniGame | null = null;

  // Story & quest context
  private selectedDistrict: DistrictId | null = null;
  private activeQuest: QuestDef | null = null;
  private storyIndex = 0;
  private activeRandomEvents: Partial<Record<DistrictId, RandomEventDef>> = {};
  private lastReplayAction: (() => void) | null = null;

  // Free Mode & difficulty selection context
  private selectedFreeSongId = 'neon_pulse';
  private selectedFreeDifficulty: ChartDifficultyId = 'medium';
  private freePlayReturnTarget: 'title' | 'map' = 'title';
  private rhythmReturnMode: 'map' | 'freeplay' = 'map';
  private storyQuestDifficulty: Record<string, DifficultyId> = {};
  private activeSongId: string | undefined;
  private activeDifficulty: ChartDifficultyId | undefined;
  private activeDifficultyLevel: number | undefined;

  // Wardrobe / Costume & Title Shop state
  private wardrobeTab: 'costumes' | 'titles' | 'upgrades' = 'costumes';
  private wardrobeChar: PlayableCharId = 'raiga';
  private wardrobePreviewCostumeId: CostumeId | null = null;
  private wardrobeToastTimer: number | null = null;

  // Developer Asset & Story Previewer state
  private devPreviewTab: 'chars' | 'bgs' | 'events' = 'chars';
  private devPreviewChar: PlayableCharId = 'raiga';
  private devPreviewCostumeId: CostumeId = 'default';
  private devPreviewExpr: ExpressionIndex = 0;
  private devPreviewBgPath = 'assets/backgrounds/bg_splash.png';

  // VN dialogue history & touch swipe tracking
  private vnHistory: Array<{ speaker: string; text: string; isChoice?: boolean }> = [];
  private vnSwipeStartY: number | null = null;
  private vnSwipeStartX: number | null = null;
  private vnSwipeConsumed = false;
  private lastSfxPreviewMs = 0;

  // Cached DOM nodes
  private bgImage = document.getElementById('bg-image') as HTMLImageElement;
  private screens: Record<ScreenId, HTMLElement> = {
    title: document.getElementById('screen-title')!,
    map: document.getElementById('screen-map')!,
    freeplay: document.getElementById('screen-freeplay')!,
    vn: document.getElementById('screen-vn')!,
    rhythm: document.getElementById('screen-rhythm')!,
    minigame: document.getElementById('screen-minigame')!,
    results: document.getElementById('screen-results')!,
  };

  public init(): void {
    this.rollRandomEvents();
    this.bindStaticEvents();
    this.audio.setHitSfxVolume(this.save.sfxVolume);
    this.syncSfxVolumeUi(this.save.sfxVolume);
    this.audio.setPreviewStateListener((status) => {
      this.updateFreePlayPreviewUi(status);
      this.syncWindowHandle();
    });
    this.updateTitlePortrait();
    this.updateDeviceHint();
    this.registerWindowHandle();
    this.showScreen('title');

    window.addEventListener('resize', () => {
      if (this.screen === 'title') {
        this.updateTitlePortrait();
      } else if (this.screen === 'vn') {
        this.redrawCurrentStoryPortraits();
      }
    });

    void loadSaveData().then(({ data, hasExisting }) => {
      this.save = data;
      this.audio.setMuted(this.save.muted);
      this.audio.setHitSfxVolume(this.save.sfxVolume);
      this.syncSfxVolumeUi(this.save.sfxVolume);
      registerAutoSave(() => this.save);
      if (hasExisting && (this.save.mainStageCleared > 0 || this.save.completedQuests.length > 0)) {
        document.getElementById('btn-continue-game')?.classList.remove('hidden');
      }
      this.syncAudioButtons();
      this.updateTitlePortrait();
      if (this.screen === 'map') {
        this.updateMapHud();
        this.renderMapNodes();
      } else if (this.screen === 'freeplay') {
        this.renderFreePlayScreen();
      }
      this.syncWindowHandle();
    });
  }

  private updateDeviceHint(): void {
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
    const el = document.getElementById('title-controls-hint');
    if (el && isCoarse) {
      el.textContent = '直接觸控點擊與滑動操作四條下落軌道、地圖節點與對話選項';
    }
  }

  private syncAudioButtons(): void {
    const icon = this.audio.isMuted() ? '🔇' : '🔊';
    const mapBtn = document.getElementById('btn-toggle-audio');
    if (mapBtn) mapBtn.textContent = icon;
    const fpBtn = document.getElementById('btn-fp-toggle-audio');
    if (fpBtn) fpBtn.textContent = icon;
  }

  private bindStaticEvents(): void {
    const enterCity = () => {
      if (this.screen !== 'title') return;
      this.audio.unlock();
      this.audio.playSfx('uiClick');
      this.audio.playCityBgm();
      this.showMapScreen();
    };

    document.getElementById('btn-start-game')?.addEventListener('click', (e) => {
      e.stopPropagation();
      enterCity();
    });

    document.getElementById('btn-continue-game')?.addEventListener('click', (e) => {
      e.stopPropagation();
      enterCity();
    });

    document.getElementById('btn-title-freeplay')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.audio.playSfx('uiClick');
      this.showFreePlayScreen('title');
    });

    document.getElementById('screen-title')?.addEventListener('click', enterCity);

    document.getElementById('btn-map-freeplay')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('uiClick');
      this.showFreePlayScreen('map');
    });

    document.getElementById('btn-fp-to-map')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.showMapScreen();
    });

    document.getElementById('btn-fp-back')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      if (this.freePlayReturnTarget === 'map') {
        this.showMapScreen();
      } else {
        this.showTitleScreen();
      }
    });

    document.getElementById('btn-fp-play')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('uiClick');
      this.launchRhythmCombat(this.selectedFreeSongId, this.selectedFreeDifficulty, undefined, 'freeplay');
    });

    document.getElementById('btn-fp-speed-down')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.setHiSpeed(Math.max(1.0, Math.round((this.save.hiSpeed - 0.25) * 100) / 100));
    });

    document.getElementById('btn-fp-speed-up')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.setHiSpeed(Math.min(3.0, Math.round((this.save.hiSpeed + 0.25) * 100) / 100));
    });

    document.getElementById('btn-fp-offset-down')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.setAudioOffsetMs(this.save.audioOffsetMs - 10);
    });

    document.getElementById('btn-fp-offset-up')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.setAudioOffsetMs(this.save.audioOffsetMs + 10);
    });

    document.getElementById('btn-fp-autoplay')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.setAutoplay(!this.save.autoplay);
    });

    const bindSfxSlider = (id: string) => {
      const slider = document.getElementById(id) as HTMLInputElement | null;
      if (!slider) return;
      slider.addEventListener('input', () => {
        const pct = Number(slider.value);
        this.setSfxVolume(pct / 100, true);
      });
      slider.addEventListener('change', () => {
        const pct = Number(slider.value);
        this.setSfxVolume(pct / 100, true, true);
      });
    };
    bindSfxSlider('fp-sfx-vol');
    bindSfxSlider('pause-sfx-vol');

    const freePlayScreen = document.getElementById('screen-freeplay');
    freePlayScreen?.addEventListener('pointerdown', () => {
      if (this.screen === 'freeplay') {
        this.audio.resumeBlockedPreview();
      }
    });

    document.getElementById('fp-preview-pill')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.screen !== 'freeplay') return;
      this.audio.unlock();
      if (this.audio.isMuted()) {
        this.audio.setMuted(false);
        this.save.muted = false;
        persistSaveData(this.save);
        this.syncAudioButtons();
      }
      this.audio.resumeBlockedPreview();
    });

    const toggleMute = () => {
      this.audio.unlock();
      const next = !this.audio.isMuted();
      this.audio.setMuted(next);
      this.save.muted = next;
      persistSaveData(this.save);
      this.syncAudioButtons();
      if (!next && this.screen === 'freeplay') {
        this.audio.resumeBlockedPreview();
      }
    };

    document.getElementById('btn-toggle-audio')?.addEventListener('click', toggleMute);
    document.getElementById('btn-fp-toggle-audio')?.addEventListener('click', toggleMute);

    document.getElementById('btn-close-drawer')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      document.getElementById('district-drawer')?.classList.add('hidden');
      document.getElementById('screen-map')?.classList.remove('drawer-open');
      this.selectedDistrict = null;
      this.updateSelectedMapNode();
    });

    document.getElementById('btn-open-wardrobe')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.openWardrobeModal();
    });

    document.getElementById('btn-fp-wardrobe')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('uiClick');
      this.openWardrobeModal();
    });

    document.getElementById('btn-close-wardrobe')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.closeWardrobeModal();
    });

    const wardrobeModal = document.getElementById('modal-wardrobe');
    wardrobeModal?.addEventListener('click', (e) => {
      if (e.target === wardrobeModal) {
        this.audio.playSfx('uiClick');
        this.closeWardrobeModal();
      }
    });

    (['costumes', 'titles', 'upgrades'] as const).forEach((tab) => {
      document.getElementById(`wb-tab-${tab}`)?.addEventListener('click', () => {
        this.audio.playSfx('uiClick');
        this.wardrobeTab = tab;
        this.wardrobePreviewCostumeId = null;
        this.renderWardrobe();
      });
    });

    // Developer Asset & Story Previewer bindings
    document.getElementById('btn-title-dev')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      this.audio.playSfx('uiClick');
      this.openDevPreviewModal('chars');
    });

    document.getElementById('btn-map-dev')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playSfx('uiClick');
      this.openDevPreviewModal('chars');
    });

    document.getElementById('btn-close-dev-preview')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.closeDevPreviewModal();
    });

    const devModal = document.getElementById('modal-dev-preview');
    devModal?.addEventListener('click', (e) => {
      if (e.target === devModal) {
        this.audio.playSfx('uiClick');
        this.closeDevPreviewModal();
      }
    });

    (['chars', 'bgs', 'events'] as const).forEach((tab) => {
      document.getElementById(`dev-tab-${tab}`)?.addEventListener('click', () => {
        this.audio.playSfx('uiClick');
        this.devPreviewTab = tab;
        this.renderDevPreview();
      });
    });

    document.getElementById('btn-dev-apply-bg')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.setBackground(this.devPreviewBgPath);
    });

    // VN dialogue advance (tap/click anywhere on screen except interactive controls) & history log
    const vnScreen = document.getElementById('screen-vn');
    const vnHistoryModal = document.getElementById('vn-history-modal');

    vnScreen?.addEventListener('click', (e) => {
      if (this.screen !== 'vn') return;
      if (this.vnSwipeConsumed) {
        this.vnSwipeConsumed = false;
        return;
      }
      if (this.isVnHistoryOpen()) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('button') ||
        target?.closest('#vn-choices') ||
        target?.closest('#vn-history-modal') ||
        target?.closest('.vn-top-bar')
      ) {
        return;
      }
      this.advanceStory();
    });

    // Swipe-up on VN screen (touch/mobile) opens dialogue history
    vnScreen?.addEventListener(
      'touchstart',
      (e) => {
        if (this.screen !== 'vn' || this.isVnHistoryOpen()) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('#vn-history-modal') || target?.closest('#vn-choices')) return;
        const touch = e.touches[0];
        if (touch) {
          this.vnSwipeStartX = touch.clientX;
          this.vnSwipeStartY = touch.clientY;
          this.vnSwipeConsumed = false;
        }
      },
      { passive: true }
    );

    vnScreen?.addEventListener(
      'touchend',
      (e) => {
        if (this.screen !== 'vn' || this.vnSwipeStartY === null || this.vnSwipeStartX === null) return;
        const touch = e.changedTouches[0];
        const dy = touch ? this.vnSwipeStartY - touch.clientY : 0;
        const dx = touch ? Math.abs(touch.clientX - this.vnSwipeStartX) : 0;
        this.vnSwipeStartY = null;
        this.vnSwipeStartX = null;
        if (dy >= 46 && dy > dx * 1.2) {
          this.vnSwipeConsumed = true;
          this.audio.playSfx('uiClick');
          this.openVnHistoryModal();
        }
      },
      { passive: true }
    );

    // Mouse wheel up on VN screen (PC) opens dialogue history
    vnScreen?.addEventListener(
      'wheel',
      (e) => {
        if (this.screen !== 'vn' || this.isVnHistoryOpen()) return;
        if (e.deltaY < -24) {
          this.audio.playSfx('uiClick');
          this.openVnHistoryModal();
        }
      },
      { passive: true }
    );

    document.getElementById('btn-vn-history')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.playSfx('uiClick');
      this.openVnHistoryModal();
    });

    document.getElementById('btn-close-vn-history')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.playSfx('uiClick');
      this.closeVnHistoryModal();
    });

    vnHistoryModal?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === vnHistoryModal) {
        this.audio.playSfx('uiClick');
        this.closeVnHistoryModal();
      }
    });

    document.getElementById('btn-vn-skip')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.playSfx('uiClick');
      this.closeVnHistoryModal();
      this.finishStoryAndLaunchGameplay();
    });
    document.getElementById('btn-vn-back')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.playSfx('uiClick');
      this.closeVnHistoryModal();
      this.showMapScreen();
    });

    window.addEventListener('keydown', (e) => {
      if (this.screen === 'vn') {
        if (this.isVnHistoryOpen()) {
          if (e.code === 'Escape' || e.code === 'KeyH') {
            e.preventDefault();
            this.closeVnHistoryModal();
          }
          return;
        }
        if (e.code === 'KeyH') {
          e.preventDefault();
          this.audio.playSfx('uiClick');
          this.openVnHistoryModal();
          return;
        }
        if (e.code === 'Space' || e.code === 'Enter') {
          const choicesVisible = !document.getElementById('vn-choices')?.classList.contains('hidden');
          if (!choicesVisible) {
            e.preventDefault();
            this.advanceStory();
          }
        }
      } else if (this.screen === 'rhythm' && e.code === 'Escape') {
        this.toggleRhythmPause();
      }
    });

    // Rhythm controls
    document.getElementById('btn-rhythm-speed')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      const next = this.save.hiSpeed >= 3.0 ? 1.0 : Math.round((this.save.hiSpeed + 0.25) * 100) / 100;
      this.setHiSpeed(next);
    });
    document.getElementById('btn-rhythm-pause')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.toggleRhythmPause();
    });
    document.getElementById('btn-rhythm-resume')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.toggleRhythmPause(false);
    });
    document.getElementById('btn-rhythm-retry')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      document.getElementById('rhythm-pause-modal')?.classList.add('hidden');
      this.rhythmEngine?.destroy();
      this.rhythmEngine = null;
      this.lastReplayAction?.();
    });
    document.getElementById('btn-rhythm-quit')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      document.getElementById('rhythm-pause-modal')?.classList.add('hidden');
      this.rhythmEngine?.destroy();
      this.rhythmEngine = null;
      if (this.rhythmReturnMode === 'freeplay') {
        this.showFreePlayScreen();
      } else {
        this.showMapScreen();
      }
    });
    document.getElementById('btn-speed-down')?.addEventListener('click', () => {
      this.setHiSpeed(Math.max(1.0, Math.round((this.save.hiSpeed - 0.25) * 100) / 100));
    });
    document.getElementById('btn-speed-up')?.addEventListener('click', () => {
      this.setHiSpeed(Math.min(3.0, Math.round((this.save.hiSpeed + 0.25) * 100) / 100));
    });
    document.getElementById('btn-offset-down')?.addEventListener('click', () => {
      this.setAudioOffsetMs(this.save.audioOffsetMs - 10);
    });
    document.getElementById('btn-offset-up')?.addEventListener('click', () => {
      this.setAudioOffsetMs(this.save.audioOffsetMs + 10);
    });
    document.getElementById('btn-pause-autoplay')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.setAutoplay(!this.save.autoplay);
    });

    // Mini-game quit
    document.getElementById('btn-mg-quit')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.activeMiniGame?.destroy();
      this.activeMiniGame = null;
      this.showMapScreen();
    });

    // Results buttons
    document.getElementById('btn-res-retry')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      this.lastReplayAction?.();
    });
    document.getElementById('btn-res-map')?.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      if (this.rhythmReturnMode === 'freeplay') {
        this.showFreePlayScreen();
      } else {
        this.rollRandomEvents();
        this.showMapScreen();
      }
    });
  }

  private setHiSpeed(speed: number): void {
    this.save.hiSpeed = Math.max(1.0, Math.min(3.0, Math.round(speed * 100) / 100));
    persistSaveData(this.save);
    this.rhythmEngine?.setHiSpeed(this.save.hiSpeed);
    const label = `${this.save.hiSpeed.toFixed(2).replace(/\.00$/, '.0')}x`;
    const btn = document.getElementById('btn-rhythm-speed');
    if (btn) btn.textContent = `速度 ${label}`;
    const pauseVal = document.getElementById('pause-speed-val');
    if (pauseVal) pauseVal.textContent = label;
    const fpVal = document.getElementById('fp-speed-val');
    if (fpVal) fpVal.textContent = label;
  }

  private setAudioOffsetMs(offsetMs: number): void {
    const clamped = Math.max(-120, Math.min(120, Math.round(offsetMs / 10) * 10));
    this.save.audioOffsetMs = clamped;
    persistSaveData(this.save);
    this.rhythmEngine?.setAudioOffsetMs(clamped);
    const label = `${clamped > 0 ? `+${clamped}` : clamped} ms`;
    const pauseVal = document.getElementById('pause-offset-val');
    if (pauseVal) pauseVal.textContent = label;
    const fpVal = document.getElementById('fp-offset-val');
    if (fpVal) fpVal.textContent = label;
  }

  private setSfxVolume(vol: number, playPreview = false, forcePreview = false): void {
    const clamped = Math.max(0, Math.min(1, Math.round(vol * 100) / 100));
    this.save.sfxVolume = clamped;
    this.audio.setHitSfxVolume(clamped);
    persistSaveData(this.save);
    this.syncSfxVolumeUi(clamped);
    this.syncWindowHandle();
    if (playPreview && clamped > 0) {
      const now = performance.now();
      if (forcePreview || now - this.lastSfxPreviewMs >= 140) {
        this.lastSfxPreviewMs = now;
        this.audio.playSfx('perfect');
      }
    }
  }

  private syncSfxVolumeUi(vol: number): void {
    const pct = Math.round(Math.max(0, Math.min(1, vol)) * 100);
    const label = `${pct}%`;
    const pairs: Array<[string, string]> = [
      ['fp-sfx-vol', 'fp-sfx-vol-val'],
      ['pause-sfx-vol', 'pause-sfx-vol-val'],
    ];
    for (const [sliderId, valId] of pairs) {
      const slider = document.getElementById(sliderId) as HTMLInputElement | null;
      if (slider) {
        slider.value = String(pct);
        slider.style.setProperty('--range-pct', `${pct}%`);
      }
      const valEl = document.getElementById(valId);
      if (valEl) valEl.textContent = label;
    }
  }

  private setAutoplay(enabled: boolean): void {
    this.save.autoplay = enabled;
    persistSaveData(this.save);
    this.rhythmEngine?.setAutoplay(enabled);
    this.syncAutoplayUi(enabled);
    this.syncWindowHandle();
  }

  private syncAutoplayUi(enabled: boolean): void {
    const label = enabled ? 'ON' : 'OFF';
    const fpBtn = document.getElementById('btn-fp-autoplay');
    if (fpBtn) {
      fpBtn.textContent = label;
      fpBtn.classList.toggle('active', enabled);
      fpBtn.setAttribute('aria-pressed', String(enabled));
    }
    const pauseBtn = document.getElementById('btn-pause-autoplay');
    if (pauseBtn) {
      pauseBtn.textContent = label;
      pauseBtn.classList.toggle('active', enabled);
      pauseBtn.setAttribute('aria-pressed', String(enabled));
    }
    const badge = document.getElementById('rhythm-autoplay-badge');
    if (badge) {
      badge.classList.toggle('hidden', !enabled);
    }
  }

  private toggleRhythmPause(forceState?: boolean): void {
    if (!this.rhythmEngine) return;
    const modal = document.getElementById('rhythm-pause-modal');
    if (!modal) return;
    const willPause = forceState !== undefined ? forceState : modal.classList.contains('hidden');
    if (willPause) {
      this.rhythmEngine.pause();
      modal.classList.remove('hidden');
    } else {
      modal.classList.add('hidden');
      this.rhythmEngine.resume();
    }
  }

  private showScreen(next: ScreenId): void {
    if (next !== 'freeplay' && this.audio.isPreviewActive()) {
      this.audio.stopSongPreview(true);
    }
    this.screen = next;
    (Object.keys(this.screens) as ScreenId[]).forEach((k) => {
      this.screens[k].classList.toggle('active', k === next);
    });
    this.syncWindowHandle();
  }

  private setBackground(path: string): void {
    const resolved = getResolvedAssetUrl(path);
    if (this.bgImage.src !== resolved && this.bgImage.getAttribute('src') !== resolved) {
      this.bgImage.src = resolved;
    }
  }

  private getEquippedOutfit() {
    return OUTFITS.find((o) => o.id === this.save.equippedOutfit) ?? OUTFITS[0];
  }

  private getEquippedCostume(charId: PlayableCharId): CostumeDef {
    const equippedId = this.save.equippedCostumes?.[charId];
    const match = COSTUMES.find((c) => c.characterId === charId && c.id === equippedId);
    if (match) return match;
    return COSTUMES.find((c) => c.characterId === charId) ?? COSTUMES[0];
  }

  private getEquippedTitle(): TitleDef {
    return TITLES.find((t) => t.id === this.save.equippedTitle) ?? TITLES[0];
  }

  private updatePlayerTitleBadges(): void {
    const title = this.getEquippedTitle();
    const text = `《${title.name}》`;
    const tiers = ['tier-cyan', 'tier-gold', 'tier-crimson', 'tier-magenta', 'tier-prismatic'];
    for (const id of ['hud-player-title', 'fp-player-title', 'wb-equipped-title']) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.textContent = text;
      el.classList.remove(...tiers);
      el.classList.add(`tier-${title.tier}`);
    }
  }

  private updateTokenBalances(): void {
    const val = String(this.save.neonTokens);
    for (const id of ['hud-tokens', 'fp-tokens', 'wb-tokens']) {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    }
  }

  private calculateRhythmTokens(res: RhythmResult): number {
    if (res.autoplay) return 0;
    const base = Math.round(12 + res.difficultyLevel * 2.5);
    if (!res.cleared) {
      return Math.max(8, Math.round(base * 0.35));
    }
    const rankMultMap: Record<RhythmResult['rank'], number> = {
      S: 1.5,
      A: 1.25,
      B: 1.0,
      C: 0.75,
      D: 0.5,
    };
    const scoreBonus = Math.min(20, Math.floor(res.score / 25000));
    return Math.max(15, Math.round(base * (rankMultMap[res.rank] ?? 1.0)) + scoreBonus);
  }

  private updateTitlePortrait(): void {
    const canvas = document.getElementById('title-cast-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const raiga = this.getEquippedCostume('raiga');
    const tetsuo = this.getEquippedCostume('tetsuo');
    const goro = this.getEquippedCostume('goro');
    const kurokiba = this.getEquippedCostume('kurokiba');
    drawTitleCastShowcase(canvas, {
      raiga: { spritePath: raiga.spritePath, singleFrame: raiga.singleFrame },
      tetsuo: { spritePath: tetsuo.spritePath, singleFrame: tetsuo.singleFrame },
      goro: { spritePath: goro.spritePath, singleFrame: goro.singleFrame },
      kurokiba: { spritePath: kurokiba.spritePath, singleFrame: kurokiba.singleFrame },
    });
  }

  private rollRandomEvents(): void {
    this.activeRandomEvents = {};
    // Always place 2 active random events on unlocked districts so the city feels alive
    const unlockedCount = Math.min(DISTRICTS.length, this.save.mainStageCleared + 2);
    const shuffled = [...RANDOM_EVENTS].sort(() => Math.random() - 0.5);
    let placed = 0;
    for (const ev of shuffled) {
      const distIdx = DISTRICTS.findIndex((d) => d.id === ev.district);
      if (distIdx < unlockedCount && !this.activeRandomEvents[ev.district]) {
        this.activeRandomEvents[ev.district] = ev;
        placed++;
        if (placed >= 2) break;
      }
    }
  }

  // ===== 標題畫面 =====
  private showTitleScreen(): void {
    this.rhythmEngine?.destroy();
    this.rhythmEngine = null;
    this.activeMiniGame?.destroy();
    this.activeMiniGame = null;
    this.audio.stopSongPreview(false);
    this.setBackground('assets/backgrounds/bg_splash.png');
    this.updateTitlePortrait();
    this.showScreen('title');
  }

  // ===== 自由選曲模式（Free Mode） =====
  public showFreePlayScreen(returnTarget?: 'title' | 'map'): void {
    if (returnTarget) {
      this.freePlayReturnTarget = returnTarget;
    }
    this.rhythmEngine?.destroy();
    this.rhythmEngine = null;
    this.activeMiniGame?.destroy();
    this.activeMiniGame = null;
    this.syncAudioButtons();
    this.setHiSpeed(this.save.hiSpeed);
    this.setAudioOffsetMs(this.save.audioOffsetMs);
    this.audio.setHitSfxVolume(this.save.sfxVolume);
    this.syncSfxVolumeUi(this.save.sfxVolume);
    this.syncAutoplayUi(this.save.autoplay);

    const backBtn = document.getElementById('btn-fp-back');
    if (backBtn) {
      backBtn.textContent = this.freePlayReturnTarget === 'map' ? '返回地圖' : '返回標題';
    }

    this.renderFreePlayScreen();
    this.showScreen('freeplay');
    this.startFreePlayPreview();
  }

  private startFreePlayPreview(): void {
    const song = SONGS[this.selectedFreeSongId] ?? SONG_LIST[0];
    this.audio.playSongPreview(song.audioPath, song.previewStartSec, song.previewDurationSec);
  }

  private updateFreePlayPreviewUi(status: PreviewStatus): void {
    const pill = document.getElementById('fp-preview-pill');
    const label = document.getElementById('fp-preview-label');
    if (!pill || !label) return;

    pill.classList.toggle('is-playing', status.playing);
    pill.classList.toggle('is-muted', status.muted);
    pill.classList.toggle('is-blocked', status.blocked && !status.muted);

    if (status.muted) {
      label.textContent = '已靜音 · MUTED';
    } else if (status.blocked) {
      label.textContent = '點擊試聽 · TAP TO PREVIEW';
    } else if (status.playing) {
      label.textContent = '試聽中 · PREVIEW';
    } else {
      label.textContent = '載入試聽 · LOADING';
    }
  }

  private renderFreePlayScreen(): void {
    const song = SONGS[this.selectedFreeSongId] ?? SONG_LIST[0];
    const hasSelectedChart =
      song.additionalCharts?.[this.selectedFreeDifficulty as LevelDifficultyId] !== undefined ||
      song.charts[this.selectedFreeDifficulty as DifficultyId] !== undefined;
    if (!hasSelectedChart) {
      this.selectedFreeDifficulty = song.additionalCharts ? 'lv6' : song.storyDefaultDifficulty;
    }
    const diffSpec = getSongChart(song.id, this.selectedFreeDifficulty);
    const record = this.save.chartRecords[getChartRecordKey(song.id, diffSpec.difficulty)];

    this.updateTokenBalances();
    this.updatePlayerTitleBadges();
    this.setBackground(song.coverPath);

    // 1. Song List (Left column)
    const listEl = document.getElementById('fp-song-list');
    if (listEl) {
      listEl.innerHTML = '';
      SONG_LIST.forEach((s) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `fp-song-card ${s.id === song.id ? 'selected' : ''}`;
        btn.dataset.songId = s.id;

        const pillsHtml = s.additionalCharts
          ? `<span class="fp-mini-pill diff-extreme">Lv.6–15 · 10 charts</span>`
          : DIFFICULTY_ORDER.map((d) => {
              const sp = s.charts[d];
              const rec = this.save.chartRecords[getChartRecordKey(s.id, d)];
              const meta = DIFFICULTY_META[d];
              return `<span class="fp-mini-pill diff-${d}">${meta.shortTag} ${sp.level}${rec?.cleared ? `·${rec.rank}` : ''}</span>`;
            }).join('');

        btn.innerHTML = `
          <div class="fp-song-card-head">
            <span class="fp-song-card-title">${s.title}</span>
            <span class="fp-song-card-bpm">${s.bpm} BPM</span>
          </div>
          <div class="fp-song-card-sub">${s.subtitleEn} · ${s.genre}</div>
          <div class="fp-mini-diffs ${s.additionalCharts ? 'fp-mini-diffs-custom' : ''}">${pillsHtml}</div>
        `;
        btn.addEventListener('click', () => {
          this.audio.unlock();
          this.audio.playSfx('uiClick');
          this.selectedFreeSongId = s.id;
          this.selectedFreeDifficulty = s.additionalCharts ? 'lv6' : s.storyDefaultDifficulty;
          this.renderFreePlayScreen();
          this.startFreePlayPreview();
        });
        listEl.appendChild(btn);
      });
    }

    // 2. Detail Banner (Right column)
    const bannerImg = document.getElementById('fp-banner-img') as HTMLImageElement | null;
    if (bannerImg) bannerImg.src = getResolvedAssetUrl(song.coverPath);
    const enEl = document.getElementById('fp-song-en');
    if (enEl) enEl.textContent = song.subtitleEn;
    const titleEl = document.getElementById('fp-song-title');
    if (titleEl) titleEl.textContent = song.title;

    const durationSec = Math.round((song.totalBeats * 60) / song.bpm);
    const mins = Math.floor(durationSec / 60);
    const secs = String(durationSec % 60).padStart(2, '0');
    const metaEl = document.getElementById('fp-song-meta');
    if (metaEl) {
      metaEl.textContent = `${song.genre} · ${song.bpm} BPM · ${mins}:${secs} · ${diffSpec.notes.length} 音符`;
    }

    const bestRankEl = document.getElementById('fp-best-rank');
    const bestScoreEl = document.getElementById('fp-best-score');
    const bestComboEl = document.getElementById('fp-best-combo');
    const bestAccEl = document.getElementById('fp-best-acc');
    if (bestRankEl) bestRankEl.textContent = record ? record.rank : '--';
    if (bestScoreEl) bestScoreEl.textContent = record ? String(record.score) : '0';
    if (bestComboEl) bestComboEl.textContent = record ? String(record.maxCombo) : '0';
    if (bestAccEl) bestAccEl.textContent = record && record.accuracy > 0 ? `${record.accuracy}%` : '--%';

    // 3. Available chart difficulties (10 levels for this song only)
    const diffGrid = document.getElementById('fp-diff-grid');
    if (diffGrid) {
      diffGrid.innerHTML = '';
      const availableDifficulties: ChartDifficultyId[] = song.additionalCharts
        ? IM_GAY_LEVEL_ORDER
        : DIFFICULTY_ORDER;
      availableDifficulties.forEach((d) => {
        const sp = song.additionalCharts?.[d as LevelDifficultyId] ?? song.charts[d as DifficultyId];
        const tone = getDifficultyTone(d, sp.level);
        const meta = DIFFICULTY_META[tone];
        const rec = this.save.chartRecords[getChartRecordKey(song.id, d)];
        const card = document.createElement('button');
        card.type = 'button';
        card.dataset.difficulty = d;
        card.className = `fp-diff-card diff-${tone} ${d === this.selectedFreeDifficulty ? 'selected' : ''}`;
        const over10Tag = sp.level > 10 ? '<span class="fp-diff-over10">OVER 10</span>' : '';
        const levelName = d.startsWith('lv') ? `LEVEL ${sp.level}` : meta.nameEn;
        const levelNameZh = d.startsWith('lv') ? '等級譜面' : meta.nameZh;
        card.innerHTML = `
          <div class="fp-diff-top">
            <div>
              <div class="fp-diff-name">${levelName}</div>
              <div class="fp-diff-zh">${levelNameZh}</div>
            </div>
            ${over10Tag}
          </div>
          <div class="fp-diff-lv">Lv.${sp.level}</div>
          <div class="fp-diff-foot">
            <span>${sp.notes.length} notes</span>
            <span class="fp-diff-rank">${rec ? `${rec.rank} · ${rec.score}` : 'NEW'}</span>
          </div>
        `;
        card.addEventListener('click', () => {
          this.audio.unlock();
          this.audio.playSfx('uiClick');
          this.selectedFreeDifficulty = d;
          this.renderFreePlayScreen();
          this.audio.resumeBlockedPreview();
        });
        diffGrid.appendChild(card);
      });
    }

    const playBtn = document.getElementById('btn-fp-play');
    if (playBtn) {
      playBtn.textContent = `開始演奏 · ${diffSpec.difficultyLabel}`;
    }
  }

  // ===== 城市地圖中樞 =====
  private showMapScreen(): void {
    this.rhythmEngine?.destroy();
    this.rhythmEngine = null;
    this.activeMiniGame?.destroy();
    this.activeMiniGame = null;
    this.selectedDistrict = null;
    document.getElementById('district-drawer')?.classList.add('hidden');
    document.getElementById('screen-map')?.classList.remove('drawer-open');

    this.audio.stopSongPreview(false);
    this.setBackground('assets/backgrounds/city_map.png');
    this.audio.playCityBgm();
    this.updateMapHud();
    this.renderMapNodes();
    this.showScreen('map');
  }

  private updateMapHud(): void {
    const coinsEl = document.getElementById('hud-coins');
    const crystalsEl = document.getElementById('hud-crystals');
    const chapEl = document.getElementById('hud-chapter-label');
    if (coinsEl) coinsEl.textContent = String(this.save.coins);
    if (crystalsEl) crystalsEl.textContent = String(this.save.crystals);
    this.updateTokenBalances();
    this.updatePlayerTitleBadges();
    if (chapEl) {
      const labels = [
        '主線進度：第一章・霓虹商店街',
        '主線進度：第二章・緋紅神社祭壇',
        '主線進度：第三章・地下音律舞台',
        '主線進度：最終章・天際塔頂',
        '主線已通關・自由探索模式',
      ];
      chapEl.textContent = labels[Math.min(4, this.save.mainStageCleared)];
    }
    const audioBtn = document.getElementById('btn-toggle-audio');
    if (audioBtn) audioBtn.textContent = this.audio.isMuted() ? '🔇' : '🔊';
  }

  private updateSelectedMapNode(): void {
    const board = document.getElementById('map-board');
    if (!board) return;
    board.querySelectorAll<HTMLButtonElement>('.map-node').forEach((node) => {
      node.classList.toggle('selected', node.dataset.district === this.selectedDistrict);
    });
  }

  private renderMapNodes(): void {
    const board = document.getElementById('map-board');
    if (!board) return;
    board.innerHTML = '';

    DISTRICTS.forEach((dist) => {
      const districtQuests = QUESTS.filter((q) => q.district === dist.id);
      const mainQuest = districtQuests.find((q) => q.kind === 'main');
      const freeQuest = districtQuests.find((q) => q.kind === 'free');
      const randEvent = this.activeRandomEvents[dist.id];

      const isMainNext =
        mainQuest !== undefined &&
        mainQuest.mainStageIndex === this.save.mainStageCleared;
      const isMainCleared =
        mainQuest !== undefined &&
        mainQuest.mainStageIndex !== undefined &&
        this.save.mainStageCleared > mainQuest.mainStageIndex;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.district = dist.id;
      btn.className = `map-node ${isMainNext ? 'has-main' : ''} ${this.selectedDistrict === dist.id ? 'selected' : ''}`;
      btn.style.left = `${dist.mapX}%`;
      btn.style.top = `${dist.mapY}%`;

      const badges: string[] = [];
      if (isMainNext) badges.push('<span class="node-badge badge-main">主線</span>');
      else if (isMainCleared) badges.push('<span class="node-badge badge-clear">已通關</span>');
      if (freeQuest) badges.push('<span class="node-badge badge-free">自由任務</span>');
      if (randEvent) badges.push('<span class="node-badge badge-event">⚡ 事件</span>');

      btn.innerHTML = `
        <div class="map-node-pin">${dist.icon}</div>
        <div class="map-node-label">${dist.name}</div>
        <div class="map-node-badges">${badges.join('')}</div>
      `;

      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playSfx('uiClick');
        this.openDistrictDrawer(dist.id);
      });
      board.appendChild(btn);
    });
  }

  private openDistrictDrawer(districtId: DistrictId): void {
    const dist = DISTRICTS.find((d) => d.id === districtId);
    if (!dist) return;
    this.selectedDistrict = districtId;
    this.updateSelectedMapNode();

    const drawer = document.getElementById('district-drawer')!;
    document.getElementById('drawer-district-sub')!.textContent = dist.subtitle;
    document.getElementById('drawer-district-name')!.textContent = dist.name;
    document.getElementById('drawer-district-desc')!.textContent = dist.description;

    const listEl = document.getElementById('drawer-quest-list')!;
    listEl.innerHTML = '';

    // 1. Random Event card if present
    const ev = this.activeRandomEvents[districtId];
    if (ev) {
      const card = document.createElement('div');
      card.className = 'quest-card type-event';
      card.innerHTML = `
        <div class="quest-card-top">
          <span class="quest-card-title">⚡ 隨機事件：${ev.title}</span>
          <span class="node-badge badge-event">限時突發</span>
        </div>
        <div class="quest-card-meta">${ev.description}</div>
        <div class="quest-card-footer">
          <span class="quest-reward">獎勵：額外都市幣 / 音律結晶</span>
          <button class="btn-primary btn-sm" type="button">前往查看</button>
        </div>
      `;
      card.querySelector('button')?.addEventListener('click', () => {
        this.audio.playSfx('uiClick');
        this.openRandomEventModal(ev);
      });
      listEl.appendChild(card);
    }

    // 2. Main & Free Quests in this district
    const quests = QUESTS.filter((q) => q.district === districtId);
    for (const q of quests) {
      const locked = q.requiresMainStage !== undefined && this.save.mainStageCleared < q.requiresMainStage;
      const done = this.save.completedQuests.includes(q.id);
      const card = document.createElement('div');
      card.className = `quest-card ${q.kind === 'main' ? 'type-main' : ''}`;

      const badgeHtml =
        q.kind === 'main'
          ? done
            ? '<span class="node-badge badge-clear">已完成</span>'
            : '<span class="node-badge badge-main">主線任務</span>'
          : '<span class="node-badge badge-free">自由任務</span>';

      let diffRowHtml = '';
      if (q.combatSongId && SONGS[q.combatSongId]) {
        const songDef = SONGS[q.combatSongId];
        const chosenDiff = this.storyQuestDifficulty[q.id] ?? songDef.storyDefaultDifficulty;
        this.storyQuestDifficulty[q.id] = chosenDiff;
        const btns = DIFFICULTY_ORDER.map((d) => {
          const sp = songDef.charts[d];
          const meta = DIFFICULTY_META[d];
          return `<button type="button" class="quest-diff-btn ${d === chosenDiff ? 'active' : ''}" data-qdiff="${d}">${meta.shortTag} ${sp.level}</button>`;
        }).join('');
        diffRowHtml = `<div class="quest-diff-row">${btns}</div>`;
      }

      card.innerHTML = `
        <div class="quest-card-top">
          <span class="quest-card-title">${q.title}</span>
          ${badgeHtml}
        </div>
        <div class="quest-card-meta">${q.subtitle}<br/>${q.description}</div>
        ${diffRowHtml}
        <div class="quest-card-footer">
          <span class="quest-reward">獎勵：◈ ${q.rewardCoins} 都市幣 ＋ ✦ ${q.rewardCrystals} 結晶</span>
          <button class="${locked ? 'btn-hud' : 'btn-primary'} btn-sm quest-go-btn" type="button" ${locked ? 'disabled' : ''}>
            ${locked ? '需先完成前一章' : done ? '重新體驗' : '出發'}
          </button>
        </div>
      `;

      card.querySelectorAll<HTMLButtonElement>('.quest-diff-btn').forEach((dbtn) => {
        dbtn.addEventListener('click', () => {
          const d = dbtn.dataset.qdiff as DifficultyId | undefined;
          if (!d) return;
          this.audio.playSfx('uiClick');
          this.storyQuestDifficulty[q.id] = d;
          card.querySelectorAll<HTMLButtonElement>('.quest-diff-btn').forEach((b) => {
            b.classList.toggle('active', b.dataset.qdiff === d);
          });
        });
      });

      if (!locked) {
        card.querySelector('.quest-go-btn')?.addEventListener('click', () => {
          this.audio.playSfx('uiClick');
          this.startQuestStory(q);
        });
      }
      listEl.appendChild(card);
    }

    drawer.classList.remove('hidden');
    document.getElementById('screen-map')?.classList.add('drawer-open');
  }

  // ===== 隨機事件彈窗 =====
  private openRandomEventModal(ev: RandomEventDef): void {
    const modal = document.getElementById('modal-event')!;
    document.getElementById('event-title')!.textContent = ev.title;
    document.getElementById('event-desc')!.textContent = ev.description;
    const choicesEl = document.getElementById('event-choices')!;
    choicesEl.innerHTML = '';

    ev.choices.forEach((choice) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-secondary';
      btn.textContent = choice.label;
      btn.addEventListener('click', () => {
        this.audio.playSfx('uiClick');
        delete this.activeRandomEvents[ev.district];
        modal.classList.add('hidden');

        if (choice.launchParry) {
          this.launchMiniGame('parry', 1, '櫻雨瞬閃收集', '在金色光環貼近核心的瞬間點擊，收集數據櫻花！', 65, 25);
          return;
        }

        const mult = 1 + this.save.upgrades.network * 0.12;
        const addCoins = Math.round((choice.coins ?? 0) * mult);
        const addCrystals = Math.round((choice.crystals ?? 0) * mult);
        this.save.coins += addCoins;
        this.save.crystals += addCrystals;
        persistSaveData(this.save);
        this.updateMapHud();
        this.renderMapNodes();
        if (this.selectedDistrict) this.openDistrictDrawer(this.selectedDistrict);

        // Quick feedback inside modal
        this.showEventOutcome(ev.title, choice.outcomeText, addCoins, addCrystals);
      });
      choicesEl.appendChild(btn);
    });

    modal.classList.remove('hidden');
  }

  private showEventOutcome(title: string, text: string, coins: number, crystals: number): void {
    const modal = document.getElementById('modal-event')!;
    document.getElementById('event-title')!.textContent = `${title}・完成`;
    const parts: string[] = [];
    if (coins > 0) parts.push(`◈ 都市幣 +${coins}`);
    if (crystals > 0) parts.push(`✦ 音律結晶 +${crystals}`);
    document.getElementById('event-desc')!.textContent = `${text}\n${parts.join('　')}`;
    const choicesEl = document.getElementById('event-choices')!;
    choicesEl.innerHTML = '';
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn-primary';
    ok.textContent = '收下獎勵';
    ok.addEventListener('click', () => {
      this.audio.playSfx('uiClick');
      modal.classList.add('hidden');
    });
    choicesEl.appendChild(ok);
    modal.classList.remove('hidden');
  }

  // ===== 視覺小說劇情對話 =====
  private startQuestStory(quest: QuestDef): void {
    this.activeQuest = quest;
    this.storyIndex = 0;
    this.vnHistory = [];
    this.closeVnHistoryModal();
    const dist = DISTRICTS.find((d) => d.id === quest.district);
    if (dist) {
      this.setBackground(dist.bgPath);
      document.getElementById('vn-location-name')!.textContent = `${dist.name}・${quest.title}`;
    }
    const skipBtn = document.getElementById('btn-vn-skip');
    if (skipBtn) {
      skipBtn.textContent = quest.combatSongId ? '直接進入節奏戰鬥' : '直接進入小遊戲';
    }
    const hintEl = document.getElementById('vn-continue-hint');
    if (hintEl) {
      const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
      hintEl.textContent = isCoarse
        ? '點擊畫面任意處繼續 ▼　｜　上滑查看對話紀錄'
        : '點擊畫面任意處或按空白鍵繼續 ▼　｜　滾輪上滑 / H 鍵查看紀錄';
    }
    document.getElementById('vn-affinity-toast')?.classList.add('hidden');
    this.showScreen('vn');
    this.renderStoryLine();
  }

  private isVnHistoryOpen(): boolean {
    return !document.getElementById('vn-history-modal')?.classList.contains('hidden');
  }

  private openVnHistoryModal(): void {
    const modal = document.getElementById('vn-history-modal');
    const listEl = document.getElementById('vn-history-list');
    if (!modal || !listEl) return;

    listEl.innerHTML = '';
    if (this.vnHistory.length === 0) {
      listEl.innerHTML = '<div class="vn-history-empty">目前還沒有對話紀錄。</div>';
    } else {
      this.vnHistory.forEach((entry) => {
        const item = document.createElement('div');
        item.className = `vn-history-item ${entry.isChoice ? 'is-choice' : ''}`;
        const sp = document.createElement('div');
        sp.className = 'vn-history-speaker';
        sp.textContent = entry.speaker;
        const txt = document.createElement('div');
        txt.className = 'vn-history-text';
        txt.textContent = entry.text;
        item.appendChild(sp);
        item.appendChild(txt);
        listEl.appendChild(item);
      });
    }

    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
      listEl.scrollTop = listEl.scrollHeight;
    });
  }

  private closeVnHistoryModal(): void {
    document.getElementById('vn-history-modal')?.classList.add('hidden');
  }

  private applyPortraitSlot(slotId: string, char?: { id: CharacterId; expr: ExpressionIndex }, isSpeaking = false): void {
    const slot = document.getElementById(slotId);
    if (!slot) return;
    if (!char || char.id === 'narrator') {
      slot.classList.add('hidden');
      return;
    }
    slot.classList.remove('hidden');
    slot.classList.toggle('active-speaker', isSpeaking);
    slot.classList.toggle('dimmed', !isSpeaking);

    const canvas = slot.querySelector('.portrait-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;

    const speakerNames: Record<CharacterId, string> = {
      raiga: '雷牙',
      tetsuo: '鐵雄',
      goro: '剛狼',
      kurokiba: '黑牙',
      narrator: '旁白',
    };

    const costume = this.getEquippedCostume(char.id as PlayableCharId);
    drawPortraitToCanvas(canvas, costume.spritePath, char.expr, costume.singleFrame, {
      characterId: char.id,
      speakerName: speakerNames[char.id],
    });
  }

  private redrawCurrentStoryPortraits(): void {
    if (!this.activeQuest) return;
    const line = this.activeQuest.storyLines[this.storyIndex];
    if (!line) return;
    this.applyPortraitSlot('vn-char-left', line.leftChar, line.speaker === line.leftChar?.id);
    this.applyPortraitSlot('vn-char-right', line.rightChar, line.speaker === line.rightChar?.id);
  }

  private renderStoryLine(): void {
    if (!this.activeQuest) return;
    const line = this.activeQuest.storyLines[this.storyIndex];
    if (!line) {
      this.finishStoryAndLaunchGameplay();
      return;
    }

    document.getElementById('vn-speaker-name')!.textContent = line.speakerName;
    document.getElementById('vn-dialogue-text')!.textContent = line.text;
    this.audio.playSfx('dialogue');

    const lastLog = this.vnHistory[this.vnHistory.length - 1];
    if (!lastLog || lastLog.speaker !== line.speakerName || lastLog.text !== line.text) {
      this.vnHistory.push({ speaker: line.speakerName, text: line.text });
    }

    this.applyPortraitSlot('vn-char-left', line.leftChar, line.speaker === line.leftChar?.id);
    this.applyPortraitSlot('vn-char-right', line.rightChar, line.speaker === line.rightChar?.id);

    // Comic cut-in banner with close-up character portrait
    const banner = document.getElementById('vn-comic-banner')!;
    if (line.comicBanner) {
      document.getElementById('vn-comic-text')!.textContent = line.comicBanner;
      banner.classList.remove('hidden');
      const cutinCanvas = document.getElementById('vn-comic-cutin') as HTMLCanvasElement | null;
      if (cutinCanvas) {
        const focusChar =
          (line.speaker === line.rightChar?.id ? line.rightChar : line.leftChar) ??
          line.rightChar ??
          line.leftChar ?? { id: 'raiga' as CharacterId, expr: 1 as ExpressionIndex };
        const charKey: PlayableCharId =
          focusChar.id === 'narrator' ? 'raiga' : (focusChar.id as PlayableCharId);
        const costume = this.getEquippedCostume(charKey);
        drawPortraitToCanvas(cutinCanvas, costume.spritePath, focusChar.expr, costume.singleFrame, {
          characterId: focusChar.id,
          speakerName: line.speakerName,
          closeUp: true,
        });
      }
    } else {
      banner.classList.add('hidden');
    }

    // Branching choices
    const choicesBox = document.getElementById('vn-choices')!;
    choicesBox.innerHTML = '';
    if (line.choices && line.choices.length > 0) {
      line.choices.forEach((ch) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vn-choice-btn';
        btn.textContent = ch.text;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.audio.playSfx('uiClick');
          this.vnHistory.push({ speaker: '你的選擇', text: ch.text, isChoice: true });
          if (ch.rewardCoins) this.save.coins += ch.rewardCoins;
          if (ch.rewardCrystals) this.save.crystals += ch.rewardCrystals;
          persistSaveData(this.save);
          if (ch.affinityText) {
            const toast = document.getElementById('vn-affinity-toast')!;
            toast.textContent = ch.affinityText;
            toast.classList.remove('hidden');
          }
          choicesBox.classList.add('hidden');
          this.storyIndex = ch.nextIndex ?? this.storyIndex + 1;
          this.renderStoryLine();
        });
        choicesBox.appendChild(btn);
      });
      choicesBox.classList.remove('hidden');
    } else {
      choicesBox.classList.add('hidden');
    }
  }

  private advanceStory(): void {
    if (this.isVnHistoryOpen()) return;
    const choicesVisible = !document.getElementById('vn-choices')?.classList.contains('hidden');
    if (choicesVisible) return;
    this.storyIndex++;
    this.renderStoryLine();
  }

  private finishStoryAndLaunchGameplay(): void {
    this.closeVnHistoryModal();
    if (!this.activeQuest) {
      this.showMapScreen();
      return;
    }
    const q = this.activeQuest;
    if (q.combatSongId) {
      const diff = this.storyQuestDifficulty[q.id] ?? SONGS[q.combatSongId]?.storyDefaultDifficulty ?? 'medium';
      this.launchRhythmCombat(q.combatSongId, diff, q, 'map');
    } else if (q.miniGame) {
      this.launchMiniGame(
        q.miniGame.type,
        q.miniGame.difficulty,
        q.miniGame.title,
        q.miniGame.subtitle,
        q.rewardCoins,
        q.rewardCrystals,
        q
      );
    } else {
      this.showMapScreen();
    }
  }

  // ===== 雙視窗同步四軌節奏戰鬥 =====
  public launchRhythmCombat(
    songId: string,
    difficulty?: ChartDifficultyId,
    quest?: QuestDef,
    returnMode: 'map' | 'freeplay' = 'map',
    autoplayOverride?: boolean
  ): void {
    const chart = getSongChart(songId, difficulty);
    this.rhythmReturnMode = returnMode;
    this.activeSongId = chart.id;
    this.activeDifficulty = chart.difficulty;
    this.activeDifficultyLevel = chart.difficultyLevel;
    const useAutoplay = autoplayOverride !== undefined ? autoplayOverride : this.save.autoplay;
    this.lastReplayAction = () =>
      this.launchRhythmCombat(chart.id, chart.difficulty, quest, returnMode, autoplayOverride);

    this.rhythmEngine?.destroy();
    this.rhythmEngine = null;

    document.getElementById('rhythm-song-title')!.textContent = chart.title;
    document.getElementById('rhythm-song-meta')!.textContent = `${chart.genre} · ${chart.bpm} BPM · ${chart.difficultyLabel}`;
    document.getElementById('rhythm-pause-modal')?.classList.add('hidden');
    const quitBtn = document.getElementById('btn-rhythm-quit');
    if (quitBtn) {
      quitBtn.textContent = returnMode === 'freeplay' ? '返回自由選曲' : '撤退返回地圖';
    }
    this.setHiSpeed(this.save.hiSpeed);
    this.setAudioOffsetMs(this.save.audioOffsetMs);
    this.audio.setHitSfxVolume(this.save.sfxVolume);
    this.syncSfxVolumeUi(this.save.sfxVolume);
    this.syncAutoplayUi(useAutoplay);

    const outfit = this.getEquippedOutfit();
    const maxHp = 100 + outfit.hpBonus + this.save.upgrades.reflex * 10;
    const scoreMult = outfit.scoreMult * (1 + this.save.upgrades.focus * 0.06);
    const missDamage = outfit.id === 'shrine' ? 4 : 6;

    this.showScreen('rhythm');
    const canvas = document.getElementById('rhythm-canvas') as HTMLCanvasElement;

    this.rhythmEngine = new RhythmEngine(canvas, this.audio, {
      chart,
      hiSpeed: this.save.hiSpeed,
      audioOffsetMs: this.save.audioOffsetMs,
      autoplay: useAutoplay,
      maxHp,
      scoreMult,
      feverMult: outfit.feverMult,
      missDamage,
      onHudUpdate: ({ score, hp, maxHp: mhp, fever }) => {
        document.getElementById('rhythm-score')!.textContent = String(score).padStart(6, '0');
        document.getElementById('rhythm-hp-text')!.textContent = String(hp);
        (document.getElementById('rhythm-hp-fill') as HTMLElement).style.width = `${Math.max(0, (hp / mhp) * 100)}%`;
        (document.getElementById('rhythm-fever-fill') as HTMLElement).style.width = `${fever}%`;
        this.syncWindowHandle();
      },
      onFinish: (result) => this.handleRhythmFinish(result, quest),
    });

    this.rhythmEngine.start();
    this.syncWindowHandle();
  }

  private handleRhythmFinish(res: RhythmResult, quest?: QuestDef): void {
    let badgeText = '';
    let rewardsText = '';

    if (res.autoplay) {
      // Autoplay runs never overwrite player high scores, chart records, or award Neon Tokens
      badgeText = '自動演奏完成 · AUTOPLAY';
      rewardsText = '自動演奏模式（不計入最高分、排行榜紀錄與霓虹代幣）';
    } else {
      const mult = 1 + this.save.upgrades.network * 0.12;
      const baseCoins = quest?.rewardCoins ?? (res.difficultyLevel >= 14 ? 110 : res.difficultyLevel >= 11 ? 95 : 75);
      const baseCrystals = quest?.rewardCrystals ?? (res.difficultyLevel >= 14 ? 35 : res.difficultyLevel >= 11 ? 28 : 20);
      let earnedCoins = res.cleared ? Math.round(baseCoins * mult) : 20;
      let earnedCrystals = res.cleared ? Math.round(baseCrystals * mult) : 5;
      const earnedTokens = this.calculateRhythmTokens(res);

      if (res.cleared) {
        if (res.rank === 'S') {
          earnedCoins += 35;
          earnedCrystals += 15;
        }
        if (quest) {
          if (!this.save.completedQuests.includes(quest.id)) {
            this.save.completedQuests.push(quest.id);
          }
          if (quest.mainStageIndex !== undefined && this.save.mainStageCleared <= quest.mainStageIndex) {
            this.save.mainStageCleared = quest.mainStageIndex + 1;
          }
        }
      }

      // Update per-difficulty chart record
      const recKey = getChartRecordKey(res.songId, res.difficulty);
      const prev = this.save.chartRecords[recKey];
      const isNewRecord = !prev || res.score > prev.score;
      const bestRank =
        prev && RANK_PRIORITY[prev.rank] > RANK_PRIORITY[res.rank] ? prev.rank : res.rank;

      this.save.chartRecords[recKey] = {
        score: Math.max(prev?.score ?? 0, res.score),
        maxCombo: Math.max(prev?.maxCombo ?? 0, res.maxCombo),
        accuracy: Math.max(prev?.accuracy ?? 0, res.accuracy),
        rank: bestRank,
        cleared: Boolean(prev?.cleared || res.cleared),
      };

      this.save.neonTokens += earnedTokens;
      this.save.coins += earnedCoins;
      this.save.crystals += earnedCrystals;
      this.save.highScores[res.songId] = Math.max(this.save.highScores[res.songId] ?? 0, res.score);
      persistSaveData(this.save);
      this.updateTokenBalances();

      badgeText = res.cleared
        ? isNewRecord
          ? '節奏共鳴勝利 · ★ NEW RECORD!'
          : '節奏共鳴勝利'
        : '同步中斷・再接再厲';
      rewardsText = `獲得獎勵：⬡ 霓虹代幣 +${earnedTokens}　◈ 都市幣 +${earnedCoins}　✦ 音律結晶 +${earnedCrystals}`;
    }

    document.getElementById('res-badge')!.textContent = badgeText;
    const resultTone = getDifficultyTone(res.difficulty, res.difficultyLevel);
    document.getElementById('res-title')!.innerHTML =
      `${res.songTitle} <span class="res-diff-pill diff-${resultTone}">${res.difficultyLabel}</span>`;
    document.getElementById('res-rank')!.textContent = res.rank;

    document.getElementById('res-stats-grid')!.innerHTML = `
      <div class="res-stat-box"><span>總分數</span><strong>${res.score}</strong></div>
      <div class="res-stat-box"><span>最大連擊</span><strong>${res.maxCombo}</strong></div>
      <div class="res-stat-box"><span>準確率</span><strong>${res.accuracy}%</strong></div>
      <div class="res-stat-box"><span>完美 / 極佳</span><strong>${res.perfect} / ${res.great}</strong></div>
      <div class="res-stat-box"><span>良好</span><strong>${res.good}</strong></div>
      <div class="res-stat-box"><span>失誤</span><strong>${res.miss}</strong></div>
    `;
    document.getElementById('res-rewards')!.textContent = rewardsText;

    const returnBtn = document.getElementById('btn-res-map');
    if (returnBtn) {
      returnBtn.textContent = this.rhythmReturnMode === 'freeplay' ? '返回自由選曲' : '返回城市地圖';
    }

    this.showScreen('results');
  }

  // ===== 非音遊小遊戲（自由任務 / 隨機事件） =====
  public launchMiniGame(
    type: MiniGameType,
    difficulty: 1 | 2,
    title: string,
    subtitle: string,
    baseCoins: number,
    baseCrystals: number,
    quest?: QuestDef
  ): void {
    this.rhythmReturnMode = 'map';
    this.lastReplayAction = () =>
      this.launchMiniGame(type, difficulty, title, subtitle, baseCoins, baseCrystals, quest);

    this.activeMiniGame?.destroy();
    this.activeMiniGame = null;

    document.getElementById('mg-title')!.textContent = title;
    document.getElementById('mg-subtitle')!.textContent = subtitle;
    this.showScreen('minigame');

    const canvas = document.getElementById('mg-canvas') as HTMLCanvasElement;
    const onHud = (prog: string, timer: string) => {
      document.getElementById('mg-progress')!.textContent = prog;
      document.getElementById('mg-timer')!.textContent = timer;
    };
    const onFinish = (res: MiniGameResult) => {
      const mult = 1 + this.save.upgrades.network * 0.12;
      const coins = Math.round((res.cleared ? baseCoins : Math.round(baseCoins * 0.3)) * mult);
      const crystals = Math.round((res.cleared ? baseCrystals : Math.round(baseCrystals * 0.3)) * mult);

      this.save.coins += coins;
      this.save.crystals += crystals;
      if (res.cleared && quest && !this.save.completedQuests.includes(quest.id)) {
        this.save.completedQuests.push(quest.id);
      }
      persistSaveData(this.save);

      document.getElementById('res-badge')!.textContent = res.cleared ? '委託達成' : '時間到・部分回收';
      document.getElementById('res-title')!.textContent = res.title;
      document.getElementById('res-rank')!.textContent = res.rank;
      document.getElementById('res-stats-grid')!.innerHTML = `
        <div class="res-stat-box"><span>挑戰得分</span><strong>${res.score}</strong></div>
        <div class="res-stat-box"><span>完成進度</span><strong>${res.hits} / ${res.total}</strong></div>
      `;
      document.getElementById('res-rewards')!.textContent =
        `獲得獎勵：◈ 都市幣 +${coins}　　✦ 音律結晶 +${crystals}`;
      const returnBtn = document.getElementById('btn-res-map');
      if (returnBtn) returnBtn.textContent = '返回城市地圖';
      this.showScreen('results');
    };

    if (type === 'parry') {
      this.activeMiniGame = new ParryMiniGame(canvas, this.audio, {
        title,
        difficulty,
        reflexBonus: this.save.upgrades.reflex,
        onHudUpdate: onHud,
        onFinish,
      });
    } else {
      this.activeMiniGame = new CircuitMiniGame(canvas, this.audio, {
        title,
        difficulty,
        onHudUpdate: onHud,
        onFinish,
      });
    }
    this.activeMiniGame.start();
  }

  // ===== 造型與稱號商店彈窗 =====
  private openWardrobeModal(
    initialTab?: 'costumes' | 'titles' | 'upgrades',
    initialChar?: PlayableCharId
  ): void {
    if (initialTab) this.wardrobeTab = initialTab;
    if (initialChar) this.wardrobeChar = initialChar;
    this.wardrobePreviewCostumeId = null;
    document.getElementById('wb-toast')?.classList.add('hidden');
    document.getElementById('modal-wardrobe')?.classList.remove('hidden');
    this.renderWardrobe();
  }

  private closeWardrobeModal(): void {
    this.wardrobePreviewCostumeId = null;
    document.getElementById('modal-wardrobe')?.classList.add('hidden');
  }

  private showWardrobeToast(message: string): void {
    const toast = document.getElementById('wb-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove('hidden');
    if (this.wardrobeToastTimer !== null) {
      window.clearTimeout(this.wardrobeToastTimer);
    }
    this.wardrobeToastTimer = window.setTimeout(() => {
      toast.classList.add('hidden');
      this.wardrobeToastTimer = null;
    }, 2600);
  }

  private renderWardrobe(): void {
    this.updateTokenBalances();
    this.updatePlayerTitleBadges();
    const wbCoins = document.getElementById('wb-coins');
    const wbCrystals = document.getElementById('wb-crystals');
    if (wbCoins) wbCoins.textContent = String(this.save.coins);
    if (wbCrystals) wbCrystals.textContent = String(this.save.crystals);

    // Sync active tab buttons & panels
    (['costumes', 'titles', 'upgrades'] as const).forEach((tab) => {
      const btn = document.getElementById(`wb-tab-${tab}`);
      const panel = document.getElementById(`wb-panel-${tab}`);
      const isActive = this.wardrobeTab === tab;
      if (btn) {
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', String(isActive));
      }
      if (panel) {
        panel.classList.toggle('hidden', !isActive);
      }
    });

    // Update left preview column
    const charMeta =
      PLAYABLE_CHARACTERS.find((c) => c.id === this.wardrobeChar) ?? PLAYABLE_CHARACTERS[0];
    const equippedCostume = this.getEquippedCostume(this.wardrobeChar);
    const previewCostume =
      (this.wardrobePreviewCostumeId
        ? COSTUMES.find(
            (c) => c.characterId === this.wardrobeChar && c.id === this.wardrobePreviewCostumeId
          )
        : null) ?? equippedCostume;

    const charNameEl = document.getElementById('wb-preview-char-name');
    const charRoleEl = document.getElementById('wb-preview-char-role');
    const outfitNameEl = document.getElementById('wb-preview-outfit-name');
    if (charNameEl) charNameEl.textContent = charMeta.name;
    if (charRoleEl) charRoleEl.textContent = charMeta.role;
    if (outfitNameEl) {
      const isPreviewOnly = previewCostume.id !== equippedCostume.id;
      outfitNameEl.textContent = isPreviewOnly
        ? `試穿預覽：${previewCostume.name}`
        : `著裝中：${previewCostume.name}`;
    }

    const preview = document.getElementById('wardrobe-portrait') as HTMLCanvasElement | null;
    if (preview) {
      drawPortraitToCanvas(preview, previewCostume.spritePath, 0, previewCostume.singleFrame, {
        characterId: this.wardrobeChar,
        speakerName: charMeta.name,
      });
    }

    // 1. Character selector pills (Costumes tab)
    const charSelEl = document.getElementById('wb-char-selector');
    if (charSelEl) {
      charSelEl.innerHTML = '';
      PLAYABLE_CHARACTERS.forEach((ch) => {
        const charCostumes = COSTUMES.filter((c) => c.characterId === ch.id);
        const unlockedList = this.save.unlockedCostumes[ch.id] ?? [];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.charId = ch.id;
        btn.className = `wb-char-pill ${ch.id === this.wardrobeChar ? 'active' : ''}`;
        btn.style.setProperty('--char-accent', ch.accent);
        btn.innerHTML = `
          <strong>${ch.name}</strong>
          <span>已解鎖 ${unlockedList.length}/${charCostumes.length}</span>
        `;
        btn.addEventListener('click', () => {
          this.audio.playSfx('uiClick');
          this.wardrobeChar = ch.id;
          this.wardrobePreviewCostumeId = null;
          this.renderWardrobe();
        });
        charSelEl.appendChild(btn);
      });
    }

    // 2. Costumes list for selected character
    const outfitsEl = document.getElementById('wardrobe-outfits');
    if (outfitsEl) {
      outfitsEl.innerHTML = '';
      const charCostumes = COSTUMES.filter((c) => c.characterId === this.wardrobeChar);
      const unlockedList = this.save.unlockedCostumes[this.wardrobeChar] ?? [];
      const equippedId = this.save.equippedCostumes[this.wardrobeChar];

      charCostumes.forEach((c) => {
        const unlocked = unlockedList.includes(c.id);
        const equipped = equippedId === c.id;
        const canBuy = this.save.neonTokens >= c.costTokens;

        const stateBadge = equipped
          ? '<span class="item-state-badge state-equipped">著裝中</span>'
          : unlocked
            ? '<span class="item-state-badge state-unlocked">已解鎖</span>'
            : '<span class="item-state-badge state-locked">未解鎖</span>';

        const row = document.createElement('div');
        row.className = `item-row ${equipped ? 'is-equipped' : unlocked ? '' : 'is-locked'}`;
        row.dataset.costumeId = c.id;
        row.innerHTML = `
          <div class="item-row-info">
            <div class="item-row-head">
              <strong>${c.name}</strong>
              <span class="item-tag">${c.tag}</span>
              ${stateBadge}
            </div>
            <span>${c.description}</span>
          </div>
          <div class="item-row-actions">
            ${!equipped ? '<button class="btn-hud btn-sm wb-preview-btn" type="button">預覽</button>' : ''}
            <button class="${equipped ? 'btn-hud' : 'btn-primary'} btn-sm wb-action-btn" type="button" ${!unlocked && !canBuy ? 'disabled' : ''}>
              ${equipped ? '著裝中' : unlocked ? '換裝' : `解鎖 ⬡${c.costTokens}`}
            </button>
          </div>
        `;

        row.querySelector('.wb-preview-btn')?.addEventListener('click', () => {
          this.audio.playSfx('uiClick');
          this.wardrobePreviewCostumeId = c.id;
          this.renderWardrobe();
        });

        row.querySelector('.wb-action-btn')?.addEventListener('click', () => {
          if (equipped) return;
          if (!unlocked) {
            if (this.save.neonTokens < c.costTokens) return;
            this.save.neonTokens -= c.costTokens;
            if (!this.save.unlockedCostumes[c.characterId].includes(c.id)) {
              this.save.unlockedCostumes[c.characterId].push(c.id);
            }
            if (c.characterId === 'raiga' && !this.save.unlockedOutfits.includes(c.id as OutfitId)) {
              this.save.unlockedOutfits.push(c.id as OutfitId);
            }
            this.audio.playSfx('parryOk');
            this.showWardrobeToast(`已解鎖並換上【${charMeta.name}・${c.name}】！`);
          } else {
            this.audio.playSfx('uiClick');
            this.showWardrobeToast(`已為${charMeta.name}換上【${c.name}】`);
          }

          this.save.equippedCostumes[c.characterId] = c.id;
          if (c.characterId === 'raiga') {
            this.save.equippedOutfit = c.id as OutfitId;
          }
          this.wardrobePreviewCostumeId = null;
          persistSaveData(this.save);
          this.updateTitlePortrait();
          this.updateMapHud();
          if (this.screen === 'vn') {
            this.redrawCurrentStoryPortraits();
          }
          this.syncWindowHandle();
          this.renderWardrobe();
        });

        outfitsEl.appendChild(row);
      });
    }

    // 3. Player Titles list
    const titlesEl = document.getElementById('wardrobe-titles');
    if (titlesEl) {
      titlesEl.innerHTML = '';
      TITLES.forEach((t) => {
        const unlocked = this.save.unlockedTitles.includes(t.id);
        const equipped = this.save.equippedTitle === t.id;
        const canBuy = this.save.neonTokens >= t.costTokens;

        const stateBadge = equipped
          ? '<span class="item-state-badge state-equipped">配戴中</span>'
          : unlocked
            ? '<span class="item-state-badge state-unlocked">已解鎖</span>'
            : '<span class="item-state-badge state-locked">未解鎖</span>';

        const row = document.createElement('div');
        row.className = `item-row ${equipped ? 'is-equipped' : unlocked ? '' : 'is-locked'}`;
        row.dataset.titleId = t.id;
        row.innerHTML = `
          <div class="item-row-info">
            <div class="item-row-head">
              <span class="player-title-badge tier-${t.tier}">《${t.name}》</span>
              ${stateBadge}
            </div>
            <span>${t.description}</span>
          </div>
          <div class="item-row-actions">
            <button class="${equipped ? 'btn-hud' : 'btn-primary'} btn-sm wb-title-btn" type="button" ${!unlocked && !canBuy ? 'disabled' : ''}>
              ${equipped ? '配戴中' : unlocked ? '配戴' : `解鎖 ⬡${t.costTokens}`}
            </button>
          </div>
        `;

        row.querySelector('.wb-title-btn')?.addEventListener('click', () => {
          if (equipped) return;
          if (!unlocked) {
            if (this.save.neonTokens < t.costTokens) return;
            this.save.neonTokens -= t.costTokens;
            this.save.unlockedTitles.push(t.id as TitleId);
            this.audio.playSfx('parryOk');
            this.showWardrobeToast(`已解鎖並配戴稱號《${t.name}》！`);
          } else {
            this.audio.playSfx('uiClick');
            this.showWardrobeToast(`已切換稱號為《${t.name}》`);
          }
          this.save.equippedTitle = t.id;
          persistSaveData(this.save);
          this.updatePlayerTitleBadges();
          this.updateMapHud();
          this.syncWindowHandle();
          this.renderWardrobe();
        });

        titlesEl.appendChild(row);
      });
    }

    // 4. Capability Upgrades list
    const upgradesEl = document.getElementById('wardrobe-upgrades');
    if (upgradesEl) {
      upgradesEl.innerHTML = '';
      UPGRADES.forEach((u) => {
        const lv = this.save.upgrades[u.id];
        const maxed = lv >= u.maxLevel;
        const cost = u.baseCostCrystals + lv * 10;
        const canBuy = !maxed && this.save.crystals >= cost;

        const row = document.createElement('div');
        row.className = 'item-row';
        row.innerHTML = `
          <div class="item-row-info">
            <strong>${u.name}（Lv.${lv}/${u.maxLevel}）</strong>
            <span>${u.description}</span>
          </div>
          <button class="${maxed ? 'btn-hud' : 'btn-secondary'} btn-sm" type="button" ${!canBuy ? 'disabled' : ''}>
            ${maxed ? '已滿級' : `強化 ✦${cost}`}
          </button>
        `;
        row.querySelector('button')?.addEventListener('click', () => {
          if (!canBuy) return;
          this.audio.playSfx('parryOk');
          this.save.crystals -= cost;
          this.save.upgrades[u.id] = lv + 1;
          persistSaveData(this.save);
          this.updateMapHud();
          this.syncWindowHandle();
          this.renderWardrobe();
        });
        upgradesEl.appendChild(row);
      });
    }
  }

  // ===== 開發者素材與劇情預覽器（Developer Previewer） =====
  private openDevPreviewModal(tab?: 'chars' | 'bgs' | 'events'): void {
    if (tab) this.devPreviewTab = tab;
    const modal = document.getElementById('modal-dev-preview');
    modal?.classList.remove('hidden');
    this.renderDevPreview();
  }

  private closeDevPreviewModal(): void {
    document.getElementById('modal-dev-preview')?.classList.add('hidden');
  }

  private renderDevPreview(): void {
    (['chars', 'bgs', 'events'] as const).forEach((tab) => {
      const btn = document.getElementById(`dev-tab-${tab}`);
      const panel = document.getElementById(`dev-panel-${tab}`);
      const active = this.devPreviewTab === tab;
      btn?.classList.toggle('active', active);
      btn?.setAttribute('aria-selected', String(active));
      panel?.classList.toggle('hidden', !active);
    });

    if (this.devPreviewTab === 'chars') {
      this.renderDevCharsTab();
    } else if (this.devPreviewTab === 'bgs') {
      this.renderDevBgsTab();
    } else {
      this.renderDevEventsTab();
    }
  }

  private renderDevCharsTab(): void {
    const charMeta =
      PLAYABLE_CHARACTERS.find((c) => c.id === this.devPreviewChar) ?? PLAYABLE_CHARACTERS[0];
    const charCostumes = COSTUMES.filter((c) => c.characterId === charMeta.id);
    const activeCostume =
      charCostumes.find((c) => c.id === this.devPreviewCostumeId) ?? charCostumes[0];
    this.devPreviewCostumeId = activeCostume.id;

    // Header & main HD pixel art canvas preview
    const titleEl = document.getElementById('dev-char-title');
    if (titleEl) titleEl.textContent = `${charMeta.name} · ${activeCostume.name}`;
    const metaEl = document.getElementById('dev-char-meta');
    if (metaEl) {
      metaEl.textContent = activeCostume.singleFrame
        ? 'HD Pixel Art · 單張特繪服裝'
        : `HD Pixel Art · 4×1 表情表 #${this.devPreviewExpr}`;
    }

    const mainCanvas = document.getElementById('dev-portrait-canvas') as HTMLCanvasElement | null;
    if (mainCanvas) {
      drawPortraitToCanvas(
        mainCanvas,
        activeCostume.spritePath,
        activeCostume.singleFrame ? 0 : this.devPreviewExpr,
        activeCostume.singleFrame,
        { characterId: charMeta.id, speakerName: charMeta.name }
      );
    }

    // Expression selector buttons & 4-frame mini strip (only for 4x1 base sheets)
    const exprRow = document.getElementById('dev-expr-row');
    const strip = document.getElementById('dev-sheet-strip');
    const exprLabels = ['0 自信', '1 認真', '2 驚訝', '3 微笑'];

    if (exprRow && strip) {
      if (activeCostume.singleFrame) {
        exprRow.classList.add('hidden');
        strip.classList.add('hidden');
      } else {
        exprRow.classList.remove('hidden');
        strip.classList.remove('hidden');
        exprRow.innerHTML = '';
        exprLabels.forEach((label, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `dev-expr-btn${this.devPreviewExpr === idx ? ' active' : ''}`;
          btn.textContent = label;
          btn.addEventListener('click', () => {
            this.audio.playSfx('uiClick');
            this.devPreviewExpr = idx as ExpressionIndex;
            this.renderDevCharsTab();
          });
          exprRow.appendChild(btn);

          const mini = document.getElementById(`dev-expr-${idx}`) as HTMLCanvasElement | null;
          if (mini) {
            mini.classList.toggle('active', this.devPreviewExpr === idx);
            drawPortraitToCanvas(mini, activeCostume.spritePath, idx, false, {
              characterId: charMeta.id,
              speakerName: charMeta.name,
            });
            mini.onclick = () => {
              this.audio.playSfx('uiClick');
              this.devPreviewExpr = idx as ExpressionIndex;
              this.renderDevCharsTab();
            };
          }
        });
      }
    }

    // Character selector pills
    const charSelector = document.getElementById('dev-char-selector');
    if (charSelector) {
      charSelector.innerHTML = '';
      PLAYABLE_CHARACTERS.forEach((ch) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `wb-char-btn${ch.id === this.devPreviewChar ? ' active' : ''}`;
        btn.style.setProperty('--char-accent', ch.accent);
        btn.innerHTML = `<span class="wb-char-name">${ch.name}</span><span class="wb-char-role">${ch.role}</span>`;
        btn.addEventListener('click', () => {
          this.audio.playSfx('uiClick');
          this.devPreviewChar = ch.id;
          const first = COSTUMES.find((c) => c.characterId === ch.id);
          if (first) this.devPreviewCostumeId = first.id;
          this.devPreviewExpr = 0;
          this.renderDevCharsTab();
        });
        charSelector.appendChild(btn);
      });
    }

    // Outfits list for selected character
    const outfitList = document.getElementById('dev-outfit-list');
    if (outfitList) {
      outfitList.innerHTML = '';
      charCostumes.forEach((c) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `dev-outfit-item${c.id === activeCostume.id ? ' active' : ''}`;
        btn.innerHTML = `
          <div>
            <div class="dev-outfit-name">${c.name}</div>
            <div class="dev-outfit-desc">${c.description}</div>
          </div>
          <span class="dev-outfit-tag">${c.tag}</span>
        `;
        btn.addEventListener('click', () => {
          this.audio.playSfx('uiClick');
          this.devPreviewCostumeId = c.id;
          this.renderDevCharsTab();
        });
        outfitList.appendChild(btn);
      });
    }
  }

  private renderDevBgsTab(): void {
    const bgItems = [
      { title: '標題主視覺 · XXL Citia 夜都全景', path: 'assets/backgrounds/bg_splash.png' },
      { title: 'XXL Citia 等角城市地圖', path: 'assets/backgrounds/city_map.png' },
      { title: '霓虹商店街 · 鐵雄工坊雨夜', path: 'assets/backgrounds/bg_arcade.png' },
      { title: '緋紅神社祭壇 · 剛狼結界鳥居', path: 'assets/backgrounds/bg_shrine.png' },
      { title: '地下音律舞台 · 黑牙 DJ Livehouse', path: 'assets/backgrounds/bg_livehouse.png' },
      { title: '天際塔頂 · 極光水晶中樞', path: 'assets/backgrounds/bg_skytower.png' },
      { title: '大熊重訓俱樂部 · 地下搖滾空間', path: 'assets/backgrounds/bg_bear_club.png' },
    ];

    const current = bgItems.find((b) => b.path === this.devPreviewBgPath) ?? bgItems[0];
    this.devPreviewBgPath = current.path;

    const previewImg = document.getElementById('dev-bg-preview-img') as HTMLImageElement | null;
    if (previewImg) previewImg.src = getResolvedAssetUrl(current.path);
    const titleEl = document.getElementById('dev-bg-title');
    if (titleEl) titleEl.textContent = current.title;
    const subEl = document.getElementById('dev-bg-sub');
    if (subEl) subEl.textContent = current.path;

    const grid = document.getElementById('dev-bg-grid');
    if (!grid) return;
    grid.innerHTML = '';

    bgItems.forEach((item) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `dev-bg-card${item.path === current.path ? ' active' : ''}`;
      card.innerHTML = `
        <img class="dev-bg-thumb" src="${getResolvedAssetUrl(item.path)}" alt="${item.title}">
        <div class="dev-bg-card-label">${item.title}</div>
      `;
      card.addEventListener('click', () => {
        this.audio.playSfx('uiClick');
        this.devPreviewBgPath = item.path;
        this.renderDevBgsTab();
      });
      grid.appendChild(card);
    });
  }

  private renderDevEventsTab(): void {
    const container = document.getElementById('dev-events-container');
    if (!container) return;
    container.innerHTML = '';

    const makeGroup = (heading: string): HTMLDivElement => {
      const group = document.createElement('div');
      group.className = 'dev-event-group';
      group.innerHTML = `<div class="dev-event-group-title">${heading}</div>`;
      container.appendChild(group);
      return group;
    };

    // 1. Main Story Chapters
    const mainGroup = makeGroup('主線章節劇情（一鍵直達對話）');
    QUESTS.filter((q) => q.kind === 'main').forEach((q) => {
      const row = document.createElement('div');
      row.className = 'dev-event-row';
      row.innerHTML = `
        <div class="dev-event-info">
          <div class="dev-event-title">${q.title}</div>
          <div class="dev-event-sub">${q.subtitle}</div>
        </div>
        <div class="dev-event-actions">
          <button class="btn-primary btn-sm" type="button" data-act="story">進入劇情</button>
          ${q.combatSongId ? '<button class="btn-secondary btn-sm" type="button" data-act="battle">直接戰鬥</button>' : ''}
        </div>
      `;
      row.querySelector('[data-act="story"]')?.addEventListener('click', () => {
        this.audio.playSfx('uiClick');
        this.closeDevPreviewModal();
        this.startQuestStory(q);
      });
      row.querySelector('[data-act="battle"]')?.addEventListener('click', () => {
        if (!q.combatSongId) return;
        this.audio.playSfx('uiClick');
        this.closeDevPreviewModal();
        this.launchRhythmCombat(q.combatSongId, 'hard', q, 'map', false);
      });
      mainGroup.appendChild(row);
    });

    // 2. Free Missions & Mini-Games
    const freeGroup = makeGroup('自由支線任務與非音遊小遊戲');
    QUESTS.filter((q) => q.kind === 'free').forEach((q) => {
      const row = document.createElement('div');
      row.className = 'dev-event-row';
      row.innerHTML = `
        <div class="dev-event-info">
          <div class="dev-event-title">${q.title}</div>
          <div class="dev-event-sub">${q.subtitle}</div>
        </div>
        <div class="dev-event-actions">
          <button class="btn-primary btn-sm" type="button" data-act="story">進入劇情</button>
          ${q.miniGame ? '<button class="btn-secondary btn-sm" type="button" data-act="mg">直接玩小遊戲</button>' : ''}
        </div>
      `;
      row.querySelector('[data-act="story"]')?.addEventListener('click', () => {
        this.audio.playSfx('uiClick');
        this.closeDevPreviewModal();
        this.startQuestStory(q);
      });
      row.querySelector('[data-act="mg"]')?.addEventListener('click', () => {
        if (!q.miniGame) return;
        this.audio.playSfx('uiClick');
        this.closeDevPreviewModal();
        this.launchMiniGame(
          q.miniGame.type,
          q.miniGame.difficulty,
          q.miniGame.title,
          q.miniGame.subtitle,
          q.rewardCoins,
          q.rewardCrystals,
          q
        );
      });
      freeGroup.appendChild(row);
    });

    // 3. Random Events
    const evGroup = makeGroup('都市隨機事件（即時觸發彈窗）');
    RANDOM_EVENTS.forEach((ev) => {
      const dist = DISTRICTS.find((d) => d.id === ev.district);
      const row = document.createElement('div');
      row.className = 'dev-event-row';
      row.innerHTML = `
        <div class="dev-event-info">
          <div class="dev-event-title">${ev.title}</div>
          <div class="dev-event-sub">${dist ? `${dist.icon} ${dist.name}` : ev.district} · ${ev.description}</div>
        </div>
        <div class="dev-event-actions">
          <button class="btn-secondary btn-sm" type="button">觸發事件</button>
        </div>
      `;
      row.querySelector('button')?.addEventListener('click', () => {
        this.audio.playSfx('uiClick');
        this.closeDevPreviewModal();
        this.openRandomEventModal(ev);
      });
      evGroup.appendChild(row);
    });

    // 4. All Rhythm Battle Tracks
    const songGroup = makeGroup('節奏戰鬥曲目（快速開戰 / Autoplay 檢視）');
    SONG_LIST.forEach((song) => {
      const row = document.createElement('div');
      row.className = 'dev-event-row';
      row.innerHTML = `
        <div class="dev-event-info">
          <div class="dev-event-title">${song.title} · ${song.subtitleEn}</div>
          <div class="dev-event-sub">${song.genre} · ${song.bpm} BPM</div>
        </div>
        <div class="dev-event-actions">
          <button class="btn-primary btn-sm" type="button" data-act="play">Master 開戰</button>
          <button class="btn-hud btn-sm" type="button" data-act="auto">Autoplay 檢視</button>
        </div>
      `;
      row.querySelector('[data-act="play"]')?.addEventListener('click', () => {
        this.audio.playSfx('uiClick');
        this.closeDevPreviewModal();
        this.launchRhythmCombat(song.id, 'master', undefined, 'freeplay', false);
      });
      row.querySelector('[data-act="auto"]')?.addEventListener('click', () => {
        this.audio.playSfx('uiClick');
        this.closeDevPreviewModal();
        this.launchRhythmCombat(song.id, 'master', undefined, 'freeplay', true);
      });
      songGroup.appendChild(row);
    });
  }

  // ===== window.game 偵錯與自動化測試介面 =====
  private registerWindowHandle(): void {
    window.game = {
      state: {
        screen: 'title',
        subScreen: 'title',
        score: 0,
        lives: 100,
        coins: this.save.coins,
        crystals: this.save.crystals,
        neonTokens: this.save.neonTokens,
        equippedTitle: this.save.equippedTitle,
        unlockedTitles: [...this.save.unlockedTitles],
        equippedCostumes: { ...this.save.equippedCostumes },
        unlockedCostumes: {
          raiga: [...this.save.unlockedCostumes.raiga],
          tetsuo: [...this.save.unlockedCostumes.tetsuo],
          goro: [...this.save.unlockedCostumes.goro],
          kurokiba: [...this.save.unlockedCostumes.kurokiba],
        },
        mainStageCleared: this.save.mainStageCleared,
        activeSongId: undefined,
        activeDifficulty: undefined,
        activeDifficultyLevel: undefined,
        sfxVolume: this.save.sfxVolume,
        player: {
          outfit: this.save.equippedOutfit,
          title: this.save.equippedTitle,
          combo: 0,
          hp: 100,
        },
      },
      sim: (seconds: number) => {
        this.rhythmEngine?.stepSim(seconds);
      },
      pause: () => this.toggleRhythmPause(true),
      resume: () => this.toggleRhythmPause(false),
      debugStartRhythm: (songId = 'neon_pulse', difficulty?: ChartDifficultyId, autoplay?: boolean) => {
        this.audio.unlock();
        this.launchRhythmCombat(songId, difficulty, undefined, 'freeplay', autoplay);
      },
      debugStartMiniGame: (type: MiniGameType = 'parry') => {
        this.audio.unlock();
        this.launchMiniGame(
          type,
          1,
          type === 'parry' ? '瞬閃格擋試煉' : '霓虹電路搶修',
          '自由委託小遊戲挑戰',
          80,
          25
        );
      },
      debugStartStory: (questId = 'main_1') => {
        const q = QUESTS.find((item) => item.id === questId) ?? QUESTS[0];
        this.startQuestStory(q);
      },
      debugOpenFreePlay: () => {
        this.audio.unlock();
        this.showFreePlayScreen('title');
      },
      debugOpenWardrobe: (tab?: 'costumes' | 'titles' | 'upgrades', charId?: PlayableCharId) => {
        this.audio.unlock();
        this.openWardrobeModal(tab, charId);
      },
      debugOpenDevPreview: (tab?: 'chars' | 'bgs' | 'events') => {
        this.audio.unlock();
        this.openDevPreviewModal(tab);
      },
      debugGrantTokens: (amount: number) => {
        this.save.neonTokens = Math.max(0, this.save.neonTokens + Math.floor(amount));
        persistSaveData(this.save);
        this.updateTokenBalances();
        this.syncWindowHandle();
        if (!document.getElementById('modal-wardrobe')?.classList.contains('hidden')) {
          this.renderWardrobe();
        }
      },
      debugSimulateRhythmFinish: (
        songId = 'neon_pulse',
        difficulty: ChartDifficultyId = 'hard',
        score = 128000,
        rank: 'S' | 'A' | 'B' | 'C' | 'D' = 'S',
        cleared = true,
        autoplay = false
      ) => {
        const chart = getSongChart(songId, difficulty);
        this.handleRhythmFinish({
          songId: chart.id,
          songTitle: chart.title,
          difficulty: chart.difficulty,
          difficultyLevel: chart.difficultyLevel,
          difficultyLabel: chart.difficultyLabel,
          cleared,
          autoplay,
          score,
          maxCombo: 64,
          perfect: 58,
          great: 6,
          good: 0,
          miss: 0,
          accuracy: 97.5,
          rank,
        });
      },
    };
  }

  private syncWindowHandle(): void {
    if (!window.game) return;
    window.game.state.screen =
      this.screen === 'title' ? 'title' : this.screen === 'results' ? 'gameover' : 'playing';
    window.game.state.subScreen = this.screen;
    window.game.state.score = this.rhythmEngine?.score ?? 0;
    window.game.state.lives = Math.ceil(this.rhythmEngine?.hp ?? 100);
    window.game.state.coins = this.save.coins;
    window.game.state.crystals = this.save.crystals;
    window.game.state.neonTokens = this.save.neonTokens;
    window.game.state.equippedTitle = this.save.equippedTitle;
    window.game.state.unlockedTitles = [...this.save.unlockedTitles];
    window.game.state.equippedCostumes = { ...this.save.equippedCostumes };
    window.game.state.unlockedCostumes = {
      raiga: [...this.save.unlockedCostumes.raiga],
      tetsuo: [...this.save.unlockedCostumes.tetsuo],
      goro: [...this.save.unlockedCostumes.goro],
      kurokiba: [...this.save.unlockedCostumes.kurokiba],
    };
    window.game.state.mainStageCleared = this.save.mainStageCleared;
    window.game.state.activeSongId = this.activeSongId;
    window.game.state.activeDifficulty = this.activeDifficulty;
    window.game.state.activeDifficultyLevel = this.activeDifficultyLevel;
    window.game.state.autoplay = this.rhythmEngine ? this.rhythmEngine.isAutoplay() : this.save.autoplay;
    window.game.state.sfxVolume = this.audio.getHitSfxVolume();
    const preview = this.audio.getPreviewStatus();
    window.game.state.previewActive = preview.active;
    window.game.state.previewPlaying = preview.playing;
    window.game.state.previewSongPath = preview.path;
    window.game.state.player = {
      outfit: this.save.equippedOutfit,
      title: this.save.equippedTitle,
      combo: this.rhythmEngine?.combo ?? 0,
      hp: Math.ceil(this.rhythmEngine?.hp ?? 100),
    };
  }
}
