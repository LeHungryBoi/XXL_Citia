import {
  CostumeDef,
  DistrictDef,
  OutfitDef,
  PlayableCharId,
  QuestDef,
  RandomEventDef,
  TitleDef,
  UpgradeDef,
} from '../types';

export const CHARACTER_SPRITES: Record<string, { path: string; singleFrame?: boolean }> = {
  raiga: { path: 'assets/sprites/char_raiga_sheet_4x1.png' },
  tetsuo: { path: 'assets/sprites/char_tetsuo_sheet_4x1.png' },
  goro: { path: 'assets/sprites/char_goro_sheet_4x1.png' },
  kurokiba: { path: 'assets/sprites/char_kurokiba_sheet_4x1.png' },
};

export const PLAYABLE_CHARACTERS: Array<{
  id: PlayableCharId;
  name: string;
  role: string;
  accent: string;
}> = [
  { id: 'raiga', name: '雷牙', role: '主角・音律調律者', accent: '#38e8ff' },
  { id: 'tetsuo', name: '鐵雄', role: '大熊機械師', accent: '#ffb84d' },
  { id: 'goro', name: '剛狼', role: '相撲守護神官', accent: '#ff5252' },
  { id: 'kurokiba', name: '黑牙', role: '地下巨狼 DJ', accent: '#d946ef' },
];

export const COSTUMES: CostumeDef[] = [
  // 雷牙 Raiga
  {
    id: 'default',
    characterId: 'raiga',
    name: '霓虹束帶戰裝',
    tag: '經典造型',
    description: '雷牙穿梭 XXL Citia 的招牌 Streetwear：敞開式機能夾克與皮革胸帶，攻守平衡。',
    costTokens: 0,
    spritePath: 'assets/sprites/char_raiga_sheet_4x1.png',
    singleFrame: false,
    hpBonus: 0,
    scoreMult: 1.0,
    feverMult: 1.0,
  },
  {
    id: 'shrine',
    characterId: 'raiga',
    name: '祭典赤褌羽織',
    tag: '生命 +25 · 抗傷',
    description: '剛狼親手為你繫上注連繩的緋紅祭典羽織。生命上限 +25，失誤扣血減少。',
    costTokens: 60,
    spritePath: 'assets/sprites/char_raiga_shrine.png',
    singleFrame: true,
    hpBonus: 25,
    scoreMult: 1.05,
    feverMult: 1.1,
  },
  {
    id: 'cyber',
    characterId: 'raiga',
    name: '狂潮霓虹束帶裝',
    tag: '分數 +18% · 狂熱 +25%',
    description: '黑牙替你量身打造的 Club Harness 皮革束帶。分數加成 +18%，狂熱充能速度 +25%。',
    costTokens: 110,
    spritePath: 'assets/sprites/char_raiga_cyber.png',
    singleFrame: true,
    hpBonus: 10,
    scoreMult: 1.18,
    feverMult: 1.25,
  },

  // 鐵雄 Tetsuo
  {
    id: 'tetsuo_default',
    characterId: 'tetsuo',
    name: '工坊吊帶背心',
    tag: '經典造型',
    description: '大熊機械師鐵雄在商店街工坊揮汗修機時的招牌吊帶背心與護目鏡。',
    costTokens: 0,
    spritePath: 'assets/sprites/char_tetsuo_sheet_4x1.png',
    singleFrame: false,
  },
  {
    id: 'tetsuo_fest',
    characterId: 'tetsuo',
    name: '祭典黑金法被',
    tag: '和風霓虹限定',
    description: '繡有青光電路紋樣的靛藍祭典法被，配上扭繩鉢卷，展現大熊最豪邁的祭典熱血。',
    costTokens: 50,
    spritePath: 'assets/sprites/char_tetsuo_fest.png',
    singleFrame: true,
  },
  {
    id: 'tetsuo_neon',
    characterId: 'tetsuo',
    name: '霓虹重裝工坊服',
    tag: '賽博重甲',
    description: '配備琥珀光效護肩與皮革束帶的強化作業裝甲，讓鐵雄在重拍中火力全開。',
    costTokens: 90,
    spritePath: 'assets/sprites/char_tetsuo_neon.png',
    singleFrame: true,
  },

  // 剛狼 Goro
  {
    id: 'goro_default',
    characterId: 'goro',
    name: '緋紅注連神官裝',
    tag: '經典造型',
    description: '鎮守緋紅神社的傳統赤袍與注連繩，散發沉穩厚實的相撲守護氣場。',
    costTokens: 0,
    spritePath: 'assets/sprites/char_goro_sheet_4x1.png',
    singleFrame: false,
  },
  {
    id: 'goro_street',
    characterId: 'goro',
    name: '都會街頭潮裝',
    tag: '都市機能風',
    description: '褪下神官袍換上霧黑霓虹飛行夾克與發光項鍊，連商店街都為之側目的硬派潮男。',
    costTokens: 55,
    spritePath: 'assets/sprites/char_goro_street.png',
    singleFrame: true,
  },
  {
    id: 'goro_gold',
    characterId: 'goro',
    name: '黃金雷鳴神官服',
    tag: '儀式尊榮版',
    description: '織入雷電青紋的純白金邊儀式羽織與黃金注連繩，只有在最高結界共鳴時才會披上。',
    costTokens: 100,
    spritePath: 'assets/sprites/char_goro_gold.png',
    singleFrame: true,
  },

  // 黑牙 Kurokiba
  {
    id: 'kurokiba_default',
    characterId: 'kurokiba',
    name: '暗夜 DJ 機能背心',
    tag: '經典造型',
    description: '巨狼 DJ 黑牙稱霸地下音律舞台的招牌短版皮背心與紫光耳機。',
    costTokens: 0,
    spritePath: 'assets/sprites/char_kurokiba_sheet_4x1.png',
    singleFrame: false,
  },
  {
    id: 'kurokiba_yukata',
    characterId: 'kurokiba',
    name: '夜櫻霓虹浴衣',
    tag: '夜櫻和風限定',
    description: '綴滿螢光櫻瓣與音波紋理的現代暗紫浴衣，搭配金飾耳機，妖豔又危險。',
    costTokens: 60,
    spritePath: 'assets/sprites/char_kurokiba_yukata.png',
    singleFrame: true,
  },
  {
    id: 'kurokiba_cyber',
    characterId: 'kurokiba',
    name: '極速電音帝王裝',
    tag: '極速核舞台裝',
    description: '立領等化器光條戰袍配全息護目鏡，將地下 Club 的熱度瞬間推上極限。',
    costTokens: 110,
    spritePath: 'assets/sprites/char_kurokiba_cyber.png',
    singleFrame: true,
  },
];

export const TITLES: TitleDef[] = [
  {
    id: 'rookie',
    name: 'XXL Citia 新銳',
    description: '初踏入 XXL Citia 霓虹夜街，開啟雙視窗節奏冒險的挑戰者。',
    costTokens: 0,
    tier: 'cyan',
  },
  {
    id: 'neon_fanatic',
    name: '霓虹狂熱者',
    description: '沉醉於四軌光影與重低音脈動，每晚都活躍在城市霓虹下的行者。',
    costTokens: 35,
    tier: 'cyan',
  },
  {
    id: 'iron_bear_friend',
    name: '鐵熊之友',
    description: '深受大熊機械師鐵雄信賴，工坊深夜叉燒拉麵與冰啤酒局的專屬常客。',
    costTokens: 60,
    tier: 'gold',
  },
  {
    id: 'shrine_guardian',
    name: '緋櫻結界守護者',
    description: '與相撲神官剛狼並肩鎮壓古社結界，共賞夜櫻與秘湯的熱血搭檔。',
    costTokens: 85,
    tier: 'crimson',
  },
  {
    id: 'midnight_wolf',
    name: '地下狂潮王者',
    description: '在巨狼 DJ 黑牙的雷射重拍中燃盡節奏，征服地下舞台的夜王。',
    costTokens: 110,
    tier: 'magenta',
  },
  {
    id: 'hyper_breaker',
    name: '極速破界王',
    description: '正面駕馭 Lv.10+ 極速核譜面、打破速度上限的頂尖音律戰士。',
    costTokens: 150,
    tier: 'crimson',
  },
  {
    id: 'xxl_legend',
    name: 'XXL Citia 傳奇',
    description: '響徹天際塔頂、贏得整座不夜城所有鐵漢敬佩與喝采的傳奇名號。',
    costTokens: 220,
    tier: 'prismatic',
  },
];

export const OUTFITS: OutfitDef[] = COSTUMES.filter((c) => c.characterId === 'raiga').map((c) => ({
  id: c.id as OutfitDef['id'],
  name: c.name,
  description: c.description,
  costCoins: c.costTokens,
  spritePath: c.spritePath,
  singleFrame: c.singleFrame,
  hpBonus: c.hpBonus ?? 0,
  scoreMult: c.scoreMult ?? 1.0,
  feverMult: c.feverMult ?? 1.0,
}));

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'focus',
    name: '熾熱共鳴',
    description: '每級提升節奏戰鬥分數 +6%（最高 5 級）。',
    maxLevel: 5,
    baseCostCrystals: 15,
  },
  {
    id: 'reflex',
    name: '鐵漢體魄',
    description: '每級增加生命上限 +10 並放寬小遊戲格擋視窗（最高 5 級）。',
    maxLevel: 5,
    baseCostCrystals: 15,
  },
  {
    id: 'network',
    name: 'XXL Citia 人脈',
    description: '每級提升所有任務與事件獲得的都市幣與結晶 +12%（最高 5 級）。',
    maxLevel: 5,
    baseCostCrystals: 20,
  },
];

export const DISTRICTS: DistrictDef[] = [
  {
    id: 'arcade',
    name: '霓虹商店街',
    subtitle: 'XXL Citia 核心・大熊技師鐵雄的工坊',
    description: '雨夜中倒映著全息看板與暖紅燈籠的熱鬧拱廊，空氣中飄著拉麵香氣與重低音 Groove。',
    icon: '🏮',
    bgPath: 'assets/backgrounds/bg_arcade.png',
    mapX: 23,
    mapY: 71,
  },
  {
    id: 'shrine',
    name: '緋紅神社祭壇',
    subtitle: '丘陵古社・相撲神官剛狼守護之地',
    description: '佇立於 XXL Citia 高處的現代古社，鳥居上流動著青色結界電路，夜風中滿是熱血與櫻瓣。',
    icon: '⛩️',
    bgPath: 'assets/backgrounds/bg_shrine.png',
    mapX: 26,
    mapY: 28,
  },
  {
    id: 'livehouse',
    name: '地下音律舞台',
    subtitle: '深夜狂潮・巨狼 DJ 黑牙的主場',
    description: '匯聚整座 XXL Citia 最狂野挑戰者的地下 Club，汗水、雷射與重拍在這裡永不停歇。',
    icon: '🎧',
    bgPath: 'assets/backgrounds/bg_livehouse.png',
    mapX: 77,
    mapY: 74,
  },
  {
    id: 'skytower',
    name: '天際塔頂',
    subtitle: '雲端觀景台・XXL Citia 頻率中樞',
    description: '俯瞰整座 XXL Citia 的水晶尖塔頂端，極光能量流在此交會，見證最炙熱的羈絆。',
    icon: '🗼',
    bgPath: 'assets/backgrounds/bg_skytower.png',
    mapX: 81,
    mapY: 32,
  },
];

export const QUESTS: QuestDef[] = [
  // ===== 主線任務 1：霓虹商店街（大熊機械師・鐵雄） =====
  {
    id: 'main_1',
    district: 'arcade',
    kind: 'main',
    title: '第一章：雨夜工坊・大熊的緊急呼叫',
    subtitle: '主線劇情 ＋ 節奏戰鬥《霓虹脈動》',
    description: '商店街的音響網路突然暴走！趕往大熊機械師鐵雄的工坊，並肩啟動雙視窗共鳴系統平息雜訊。',
    mainStageIndex: 0,
    requiresMainStage: 0,
    combatSongId: 'neon_pulse',
    rewardCoins: 90,
    rewardCrystals: 25,
    storyLines: [
      {
        speaker: 'narrator',
        speakerName: '旁白',
        text: '深夜的 XXL Citia，細雨打濕了商店街的石板路。蒸氣與霓虹交織的拱廊裡，傳來低沉失控的電流轟鳴。',
        leftChar: { id: 'raiga', expr: 0 },
      },
      {
        speaker: 'tetsuo',
        speakerName: '鐵雄',
        text: 'Yo 雷牙！我就知道一通訊息你準會衝過來！快看這整排共振音箱，剛才突然 Overload，連我這雙熊掌都快按不住啦！',
        leftChar: { id: 'raiga', expr: 0 },
        rightChar: { id: 'tetsuo', expr: 2 },
      },
      {
        speaker: 'raiga',
        speakerName: '雷牙',
        text: '看你背心都被汗浸濕了，Big boy。別硬撐，我把雙視窗同步增幅器接上——上方預視掃描線配下方四軌重拍，這波雜訊交給我來壓。',
        leftChar: { id: 'raiga', expr: 0 },
        rightChar: { id: 'tetsuo', expr: 0 },
      },
      {
        speaker: 'tetsuo',
        speakerName: '鐵雄',
        text: 'Haha，每次看你推眼鏡準備開幹的樣子，我都覺得超可靠……也超 Hot 的。說吧，搭檔，這場你想怎麼玩？',
        leftChar: { id: 'raiga', expr: 2 },
        rightChar: { id: 'tetsuo', expr: 0 },
        choices: [
          {
            text: '「把主頻道交給我，你專心在背後替我撐腰就行。」',
            rewardCrystals: 8,
            affinityText: '鐵雄咧嘴笑著用力拍了拍你的背，眼神滿是信任（音律結晶 +8）',
          },
          {
            text: '「撐完這場，今晚去你工坊喝一杯，順便讓我幫你按按緊繃的肩膀。」',
            rewardCoins: 35,
            affinityText: '鐵雄耳根微紅，低聲笑說「Deal，那你今晚別想早回去了」（都市幣 +35）',
          },
        ],
      },
      {
        speaker: 'tetsuo',
        speakerName: '鐵雄',
        text: 'Alright！供電全開、頻率鎖定——曲目《霓虹脈動》導入！雷牙，Drop the beat，讓整條街見識咱們倆的 Vibe 吧！',
        leftChar: { id: 'raiga', expr: 1 },
        rightChar: { id: 'tetsuo', expr: 3 },
        comicBanner: '雙視窗同步啟動・霓虹脈動！',
      },
    ],
  },

  // ===== 自由任務 1：鐵雄支線（非音遊小遊戲：霓虹電路搶修） =====
  {
    id: 'free_arcade_circuit',
    district: 'arcade',
    kind: 'free',
    title: '自由委託：鐵雄的深夜工坊搶修',
    subtitle: '鐵雄支線劇情 ＋ 非音遊小遊戲【霓虹電路配對】',
    description: '鐵雄工坊的深夜配電盤跳電了！在狹窄溫熱的後台一起配對霓虹迴路，順便收下大熊準備的宵夜與酬勞。',
    miniGame: {
      type: 'circuit',
      difficulty: 1,
      title: '霓虹電路搶修',
      subtitle: '點擊配對相同符號與顏色的霓虹能量節點，在時間內完成所有迴路！',
    },
    rewardCoins: 75,
    rewardCrystals: 20,
    storyLines: [
      {
        speaker: 'tetsuo',
        speakerName: '鐵雄',
        text: '嘿，剛好把你堵在巷口！剛才那波雜訊害我工坊後面的配電箱全亂了套，我這雙大手伸不進去，得靠你來幫忙接線。',
        leftChar: { id: 'raiga', expr: 0 },
        rightChar: { id: 'tetsuo', expr: 0 },
      },
      {
        speaker: 'raiga',
        speakerName: '雷牙',
        text: '沒問題。不過你靠這麼近照手電筒，胸口都快貼到我背上了，鐵雄。',
        leftChar: { id: 'raiga', expr: 2 },
        rightChar: { id: 'tetsuo', expr: 3 },
      },
      {
        speaker: 'tetsuo',
        speakerName: '鐵雄',
        text: 'Haha，誰叫工坊太小、咱們兩個塊頭又都不小呢！修完我請你吃特製叉燒拉麵，再加一杯冰啤酒，Chill 一下！',
        leftChar: { id: 'raiga', expr: 3 },
        rightChar: { id: 'tetsuo', expr: 3 },
      },
    ],
  },

  // ===== 主線任務 2：緋紅神社祭壇（相撲神官・剛狼） =====
  {
    id: 'main_2',
    district: 'shrine',
    kind: 'main',
    title: '第二章：緋紅祭壇・注連繩下的心跳',
    subtitle: '主線劇情 ＋ 節奏戰鬥《緋櫻電弦》',
    description: '循著訊號登上山頂的緋紅神社，魁梧的相撲守護神官剛狼正赤膊披著羽織，獨力鎮壓動搖的結界。',
    mainStageIndex: 1,
    requiresMainStage: 1,
    combatSongId: 'crimson_shamisen',
    rewardCoins: 120,
    rewardCrystals: 35,
    storyLines: [
      {
        speaker: 'narrator',
        speakerName: '旁白',
        text: '踏過青光流轉的石階，緋紅鳥居在夜風中震顫。神社中央，身披注連繩的魁梧神官雙腳紮穩馬步，肩背肌肉在霓虹櫻雨中泛著汗光。',
        rightChar: { id: 'goro', expr: 0 },
      },
      {
        speaker: 'goro',
        speakerName: '剛狼',
        text: '來者何人……喔，你就是鐵雄常掛在嘴邊、能駕馭雙重節奏視界的「雷牙」吧。體格確實比傳聞中更結實。',
        leftChar: { id: 'raiga', expr: 0 },
        rightChar: { id: 'goro', expr: 0 },
      },
      {
        speaker: 'raiga',
        speakerName: '雷牙',
        text: '你才是，光靠一雙手臂就能穩住整座鳥居結界。剛狼，這些搖滾雜訊和商店街同源，讓我站到你身旁一起淨化它。',
        leftChar: { id: 'raiga', expr: 1 },
        rightChar: { id: 'goro', expr: 2 },
      },
      {
        speaker: 'goro',
        speakerName: '剛狼',
        text: '唔……別靠那麼近說話！你身上那股夜雨混著汗水的氣息，會讓我敲鼓的節拍亂掉的……！',
        leftChar: { id: 'raiga', expr: 3 },
        rightChar: { id: 'goro', expr: 2 },
        choices: [
          {
            text: '「你的氣場比結界還燙手——別退開，跟著我的拍子並肩頂住！」',
            rewardCrystals: 12,
            affinityText: '剛狼耳根通紅卻嘴角上揚，結界光輝暴漲（音律結晶 +12）',
          },
          {
            text: '「別總是一個人硬扛，這麼寬闊的肩膀，偶爾也該靠在我身上喘口氣。」',
            rewardCoins: 45,
            affinityText: '剛狼低頭輕咳一聲，眼神滿是藏不住的溫柔（都市幣 +45）',
          },
        ],
      },
      {
        speaker: 'goro',
        speakerName: '剛狼',
        text: '哼……真拿你沒辦法！既然你都這麼說了，就接住我這首和風新搖滾《緋櫻電弦》，Showtime——一起把夜空震碎吧！',
        leftChar: { id: 'raiga', expr: 1 },
        rightChar: { id: 'goro', expr: 1 },
        comicBanner: '結界共鳴・緋櫻電弦！',
      },
    ],
  },

  // ===== 自由任務 2：剛狼支線（非音遊小遊戲：瞬閃格擋試煉） =====
  {
    id: 'free_shrine_parry',
    district: 'shrine',
    kind: 'free',
    title: '自由委託：剛狼的深夜相撲格擋修行',
    subtitle: '剛狼支線劇情 ＋ 非音遊小遊戲【瞬閃格擋試煉】',
    description: '剛狼邀你在櫻花霓虹下進行近身瞬閃修行！精準格擋殘留的雜訊靈球，修行後還有神社秘湯招待。',
    miniGame: {
      type: 'parry',
      difficulty: 1,
      title: '瞬閃格擋試煉',
      subtitle: '等待金色光環收縮至核心亮起瞬間，點擊畫面或按空白鍵完美格擋！',
    },
    rewardCoins: 85,
    rewardCrystals: 28,
    storyLines: [
      {
        speaker: 'goro',
        speakerName: '剛狼',
        text: '雷牙，祭壇周邊還有失控的雜訊靈球。這回不奏樂，我親自陪你練「瞬閃格擋」——把氣沉進丹田，看準光環收縮的一瞬間頂回去！',
        leftChar: { id: 'raiga', expr: 0 },
        rightChar: { id: 'goro', expr: 0 },
      },
      {
        speaker: 'raiga',
        speakerName: '雷牙',
        text: '有你親自當對手，我當然奉陪到底。不過練完滿身大汗，神社後院那池露天溫泉應該還熱著吧？',
        leftChar: { id: 'raiga', expr: 3 },
        rightChar: { id: 'goro', expr: 2 },
      },
      {
        speaker: 'goro',
        speakerName: '剛狼',
        text: '咳、那是自然！只要你能撐過這輪修行，我就特准你一起泡……別再調侃我了，Ready，接招！',
        leftChar: { id: 'raiga', expr: 1 },
        rightChar: { id: 'goro', expr: 3 },
      },
    ],
  },

  // ===== 主線任務 3：地下音律舞台（巨狼 DJ・黑牙） =====
  {
    id: 'main_3',
    district: 'livehouse',
    kind: 'main',
    title: '第三章：地下狂潮・巨狼的極速挑釁',
    subtitle: '主線劇情 ＋ 節奏戰鬥《極速破界》',
    description: '深入荷爾蒙與重低音沸騰的地下 Club，與魅惑狂野的巨狼 DJ 黑牙展開極速核正面對決。',
    mainStageIndex: 2,
    requiresMainStage: 2,
    combatSongId: 'hyper_break',
    rewardCoins: 150,
    rewardCrystals: 45,
    storyLines: [
      {
        speaker: 'kurokiba',
        speakerName: '黑牙',
        text: 'Well, well～這不是剛搞定大熊工坊跟古社那位大塊頭神官的新星嗎？本人比傳聞中還要壯、還要 Sexy 呢，雷牙。',
        leftChar: { id: 'raiga', expr: 0 },
        rightChar: { id: 'kurokiba', expr: 0 },
      },
      {
        speaker: 'raiga',
        speakerName: '雷牙',
        text: '少來這套，黑牙。你舞台底下的重低音陣列正把整座 XXL Citia 的頻率往天際塔灌。是你搞的鬼，還是你在等我上門？',
        leftChar: { id: 'raiga', expr: 1 },
        rightChar: { id: 'kurokiba', expr: 0 },
      },
      {
        speaker: 'kurokiba',
        speakerName: '黑牙',
        text: 'Both，怎麼樣？天際中樞已經狂暴了，我想親自試試看——你這副穿著皮革 Harness 的好身板，扛不扛得住我的極速核重拍。',
        leftChar: { id: 'raiga', expr: 2 },
        rightChar: { id: 'kurokiba', expr: 3 },
        choices: [
          {
            text: '「光用眼神挑逗可壓不住我——把速度拉到極限，看誰先喘不過氣！」',
            rewardCrystals: 15,
            affinityText: '黑牙興奮得狼耳豎起，露出銳利又迷人的笑容（音律結晶 +15）',
          },
          {
            text: '「贏了你的話，今晚的 Afterparty 和你的專屬後台，全都歸我。」',
            rewardCoins: 55,
            affinityText: '黑牙靠到你耳邊低笑：「Deal，可別讓我失望啊，猛男。」（都市幣 +55）',
          },
        ],
      },
      {
        speaker: 'kurokiba',
        speakerName: '黑牙',
        text: '這才像樣！全場雷射拉滿、低音砲開到最大——極速核《極速破界》，Let’s dance，讓我聽聽你的心跳聲吧！！',
        leftChar: { id: 'raiga', expr: 1 },
        rightChar: { id: 'kurokiba', expr: 1 },
        comicBanner: '極限音浪對決・極速破界！',
      },
    ],
  },

  // ===== 自由任務 3：黑牙支線（進階瞬閃格擋） =====
  {
    id: 'free_livehouse_parry',
    district: 'livehouse',
    kind: 'free',
    title: '自由委託：黑牙的後台高壓試音',
    subtitle: '黑牙支線劇情 ＋ 進階小遊戲【瞬閃格擋試煉】',
    description: '打烊後的地下舞台只剩你和黑牙兩人！攔截新改裝的高速音爆脈衝，贏走高額獎金與巨狼的專屬獎勵。',
    miniGame: {
      type: 'parry',
      difficulty: 2,
      title: '音爆過載格擋（進階）',
      subtitle: '高速脈衝來襲！精準抓準金色閃光瞬間反彈衝擊波！',
    },
    rewardCoins: 115,
    rewardCrystals: 38,
    storyLines: [
      {
        speaker: 'kurokiba',
        speakerName: '黑牙',
        text: 'Hey 雷牙，全場客人都散場了。幫我測試這組新改裝的音爆電容吧——節奏比神社那邊兇猛多了，只有你這副體格扛得住。',
        leftChar: { id: 'raiga', expr: 0 },
        rightChar: { id: 'kurokiba', expr: 0 },
      },
      {
        speaker: 'raiga',
        speakerName: '雷牙',
        text: 'Bring it on。不過測試完之後，你藏在吧台後面的那瓶陳年威士忌得拿出來分我一半。',
        leftChar: { id: 'raiga', expr: 3 },
        rightChar: { id: 'kurokiba', expr: 3 },
      },
    ],
  },

  // ===== 主線任務 4：天際塔頂（最終章・全員集結） =====
  {
    id: 'main_4',
    district: 'skytower',
    kind: 'main',
    title: '最終章：天際交響・XXL Citia 的黎明',
    subtitle: '最終決戰劇情 ＋ 節奏戰鬥《星穹超載》',
    description: '在極光籠罩的天際塔頂，集結鐵雄、剛狼與黑牙的熾熱共鳴，奏響屬於 XXL Citia 的最終高能樂章！',
    mainStageIndex: 3,
    requiresMainStage: 3,
    combatSongId: 'sky_overdrive',
    rewardCoins: 240,
    rewardCrystals: 80,
    storyLines: [
      {
        speaker: 'narrator',
        speakerName: '旁白',
        text: '天際塔頂夜風呼嘯，整座 XXL Citia 在腳下如星海閃耀。失控的都市核心正發出撼動雲端的共振波。',
        leftChar: { id: 'raiga', expr: 1 },
      },
      {
        speaker: 'tetsuo',
        speakerName: '鐵雄',
        text: '雷牙，Copy that？商店街全線供電都導向你那裡了！給我平平安安下來，我工坊的宵夜和冰啤酒還替你留著呢！',
        leftChar: { id: 'raiga', expr: 3 },
        rightChar: { id: 'tetsuo', expr: 3 },
      },
      {
        speaker: 'goro',
        speakerName: '剛狼',
        text: '神社的結界共鳴也已注滿。雷牙，我的心跳與你的節拍同在——結束之後，別忘了和我的溫泉之約。',
        leftChar: { id: 'raiga', expr: 2 },
        rightChar: { id: 'goro', expr: 3 },
      },
      {
        speaker: 'kurokiba',
        speakerName: '黑牙',
        text: 'Whoa，這兩位可真敢搶人啊？地下舞台的增幅器也全開了！雷牙，快點把這場幹漂亮，今晚 Afterparty 你想先跟誰喝，All yours！',
        leftChar: { id: 'raiga', expr: 3 },
        rightChar: { id: 'kurokiba', expr: 3 },
      },
      {
        speaker: 'raiga',
        speakerName: '雷牙',
        text: 'Haha，三個我都全收了！聽見了嗎，XXL Citia 的心跳聲——今晚，就由我們把這座不夜之城徹底點燃！！',
        leftChar: { id: 'raiga', expr: 1 },
        comicBanner: '最終共鳴・星穹超載！',
      },
    ],
  },
];

export const RANDOM_EVENTS: RandomEventDef[] = [
  {
    id: 'ev_ramen_surge',
    district: 'arcade',
    title: '深夜拉麵攤的猛男宵夜局',
    description: '商店街轉角的拉麵攤擠滿了剛下班的 XXL Citia 壯漢，熱情的巨漢老闆認出你，笑著端出加量叉燒邀你聊聊近況。',
    choices: [
      {
        label: '幫忙修好店裡的音響點唱機（獲得 都市幣 +50）',
        outcomeText: '老闆爽朗大笑，不只免了宵夜錢，還塞給你滿滿一袋都市幣！',
        coins: 50,
      },
      {
        label: '順手回收機台溢出的頻率結晶（獲得 音律結晶 +18）',
        outcomeText: '你俐落地回收了高純度音律結晶，贏得整排食客一陣喝采！',
        crystals: 18,
      },
    ],
  },
  {
    id: 'ev_shrine_petal',
    district: 'shrine',
    title: '夜櫻下的相撲祭典祈願',
    description: '神社鳥居綻放出絢麗的霓虹櫻花雨，幾位赤膊繫著注連繩的相撲力士正在鼓聲中進行祈福，空中飄散著高能音律碎片。',
    choices: [
      {
        label: '立刻加入瞬閃格擋收集碎片！（進入限時反應挑戰）',
        outcomeText: '熱血沸騰，準備迎接瞬閃格擋挑戰！',
        launchParry: true,
      },
      {
        label: '與力士們擊掌祈福並記錄頻率（獲得 音律結晶 +15、都市幣 +25）',
        outcomeText: '結實的擊掌聲與溫暖共鳴洗去了疲憊，收穫滿滿！',
        coins: 25,
        crystals: 15,
      },
    ],
  },
  {
    id: 'ev_dj_encore',
    district: 'livehouse',
    title: '地下派對的霓虹 Harness 改造攤',
    description: 'Club 外頭，一位穿著發光皮革背心的獸人技師正在試音，還對你的胸帶誇讚不已，邀你即興調校重低音。',
    choices: [
      {
        label: '聯手微調低頻共振相位（獲得 都市幣 +60）',
        outcomeText: '低頻震得地板發燙，技師滿意地眨了眨眼，大方付給你調音酬勞！',
        coins: 60,
      },
      {
        label: '交換稀有極速核音色取樣（獲得 音律結晶 +20）',
        outcomeText: '你獲得了珍貴的高能取樣結晶，還多交了一位地下圈好友！',
        crystals: 20,
      },
    ],
  },
  {
    id: 'ev_aurora_drop',
    district: 'skytower',
    title: '天台露天秘湯的極光夜話',
    description: '天際塔觀景台旁的霓虹露天溫泉水氣氤氳，極光正巧傾瀉在 XXL Citia 上空，空氣中漂浮著純淨的音律粒子。',
    choices: [
      {
        label: '泡進溫熱泉水並啟動吸收迴路（獲得 音律結晶 +25、都市幣 +40）',
        outcomeText: '身心徹底舒展，增幅器也吸飽了璀璨的極光能量！',
        coins: 40,
        crystals: 25,
      },
    ],
  },
];
