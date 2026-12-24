'use strict';

// Curated Mancala / Kalah Study Library (Classics & Puzzles).
// Covers opening theory, extra-turn chains, empty-pit captures, exact endgames, and variants.
const MancalaClassics = (() => {
  const E = typeof MancalaEngine !== 'undefined' ? MancalaEngine : require('./engine.js');

  const ITEMS = [
    {
      id: 'kalah-64-classic-open',
      category: 'opening',
      rules: { seeds: 4, sow: 'standard', capture: 'opp-nonempty', pieRule: false },
      title: {
        en: 'Standard (6,4) Double Extra-Turn Opening',
        'zh-TW': '標準 (6,4) 經典連走開局',
        'zh-CN': '标准 (6,4) 经典连走开局',
        ja: '標準 (6,4) 連続手番オープニング',
        ko: '표준 (6,4) 연속 턴 오프닝'
      },
      summary: {
        en: 'The textbook South opening: S3 lands in store for an extra turn, then S6 pressures North immediately.',
        'zh-TW': '最經典的先手定式：先走 S3 落入大洞獲得再走一次，緊接 S6 播入敵陣建立先手節奏與空洞威脅。',
        'zh-CN': '最经典的先手定式：先走 S3 落入大洞获得再走一次，紧接 S6 播入敌阵建立先手节奏与空洞威胁。'
      },
      moves: [2, 5, 2, 0, 1, 5, 2, 3, 4, 2]
    },
    {
      id: 'kalah-64-chain-harvest',
      category: 'tactics',
      rules: { seeds: 4, sow: 'standard', capture: 'opp-nonempty', pieRule: false },
      title: {
        en: 'Right-to-Left Extra-Turn Chain',
        'zh-TW': '由右至左連鎖再走連擊',
        'zh-CN': '由右至左连锁再走连击',
        ja: '右から左への連続手番コンボ',
        ko: '오른쪽에서 왼쪽 연속 턴 콤보'
      },
      summary: {
        en: 'Clearing pits from right to left (S6 -> S5 -> S4) chains multiple free turns without breaking alignment.',
        'zh-TW': '示範播棋最核心的「由右向左收割」心法：依序觸發大洞再走一次，一口氣連拿多顆並維持先手。',
        'zh-CN': '示范播棋最核心的「由右向左收割」心法：依序触发大洞再走一次，一口气连拿多颗并维持先手。'
      },
      fen: 'K4S00|2,4,3,2,1,1:10|3,3,2,4,3,2:8|S',
      moves: [5, 4, 5, 3]
    },
    {
      id: 'kalah-64-empty-capture',
      category: 'tactics',
      rules: { seeds: 4, sow: 'standard', capture: 'opp-nonempty', pieRule: false },
      title: {
        en: 'Empty-Pit Ambush Capture',
        'zh-TW': '空洞伏擊大捕獲',
        'zh-CN': '空洞伏击大捕获',
        ja: '空き穴への奇襲キャプチャ',
        ko: '빈 구멍 기습 포획'
      },
      summary: {
        en: 'Land the final seed in your empty S5 to capture North\'s stacked N2 pit of 9 seeds in one stroke!',
        'zh-TW': '精準計算步數讓最後一顆落入己方空洞 S5，瞬間連同對面敵洞 N2 的 9 顆棋子一網打盡！',
        'zh-CN': '精准计算步数让最后一颗落入己方空洞 S5，瞬间连同对面敌洞 N2 的 9 颗棋子一网打尽！'
      },
      fen: 'K4S00|1,3,0,2,0,1:12|2,9,1,2,3,2:10|S',
      moves: [1, 0, 5]
    },
    {
      id: 'kalah-64-starvation-endgame',
      category: 'endgame',
      rules: { seeds: 4, sow: 'standard', capture: 'opp-nonempty', pieRule: false },
      title: {
        en: 'Starvation Sweep Trap',
        'zh-TW': '清空終局陷阱與反制',
        'zh-CN': '清空终局陷阱与反制',
        ja: '枯渇スイープの罠',
        ko: '고갈 스윕 함정'
      },
      summary: {
        en: 'Do not empty your own side prematurely when North holds a huge stash—feed or capture first to win the sweep.',
        'zh-TW': '殘局經典陷阱：對手場上還囤積大量棋子時切忌急著清空己方小洞，否則會直接把剩餘子全送給對方！',
        'zh-CN': '残局经典陷阱：对手场上还囤积大量棋子时切忌急着清空己方小洞，否则会直接把剩余子全送给对方！'
      },
      fen: 'K4S00|0,0,0,2,0,1:22|4,3,2,1,0,0:13|S',
      moves: [3, 5, 0, 4]
    },
    {
      id: 'kalah-64-exact-endgame',
      category: 'endgame',
      rules: { seeds: 4, sow: 'standard', capture: 'opp-nonempty', pieRule: false },
      title: {
        en: 'Exact 1-Seed Victory Calculation',
        'zh-TW': '殘局一子精算絕殺',
        'zh-CN': '残局一子精算绝杀',
        ja: '1石差の完全読み切り終盤',
        ko: '1알 차 정밀 끝내기'
      },
      summary: {
        en: 'A razor-thin endgame where only one precise move sequence secures 25+ seeds.',
        'zh-TW': '勝負僅在一顆之間的高難度殘局！開啟「◎ 評估」可看到 AI 完整算透的精確子差。',
        'zh-CN': '胜负仅在一颗之间的高难度残局！开启「◎ 评估」可看到 AI 完整算透的精确子差。'
      },
      fen: 'K4S00|0,1,2,0,1,1:20|1,0,2,1,0,1:18|S',
      moves: [5, 4, 2, 0]
    },
    {
      id: 'kalah-64-pie-rule',
      category: 'variant',
      rules: { seeds: 4, sow: 'standard', capture: 'opp-nonempty', pieRule: true },
      title: {
        en: 'Tournament Pie Rule (Swap) Balance',
        'zh-TW': '競技交換規則（Pie Rule）平衡開局',
        'zh-CN': '竞技交换规则（Pie Rule）平衡开局',
        ja: '競技用パイ・ルール（スワップ）均衡開始',
        ko: '토너먼트 파이 룰(스왑) 균형 오프닝'
      },
      summary: {
        en: 'When South opens aggressively with S3* S6, North can invoke SWAP to claim South\'s strong opening!',
        'zh-TW': '開啟 Pie Rule 後，先手若走出最強連擊 S3* S6，後手可直接按「交換」接手先手優勢，迫使先手尋找更平衡的開局。',
        'zh-CN': '开启 Pie Rule 后，先手若走出最强连击 S3* S6，后手可直接按「交换」接手先手优势，迫使先手寻找更平衡的开局。'
      },
      moves: [2, 5, E.PIE_SWAP, 0, 2]
    },
    {
      id: 'kalah-64-avalanche',
      category: 'variant',
      rules: { seeds: 4, sow: 'avalanche', capture: 'opp-nonempty', pieRule: false },
      title: {
        en: 'Avalanche (Relay) Chain Explosion',
        'zh-TW': '連播版 Avalanche 連鎖爆發',
        'zh-CN': '连播版 Avalanche 连锁爆发',
        ja: 'アバランチ（連続種まき）大連鎖',
        ko: '아발란체(연속 뿌리기) 연쇄 폭발'
      },
      summary: {
        en: 'In Avalanche mode, landing in any non-empty pit picks it up and keeps sowing—turning one move into a massive cascade.',
        'zh-TW': '體驗人氣超高的連播規則：只要最後一顆落入非空小洞就會不斷抓起續播，一手就能橫掃半場！',
        'zh-CN': '体验人气超高的连播规则：只要最后一颗落入非空小洞就会不断抓起续播，一手就能横扫半场！'
      },
      moves: [2, 0, 5, 1]
    },
    {
      id: 'kalah-63-blitz',
      category: 'variant',
      rules: { seeds: 3, sow: 'standard', capture: 'opp-nonempty', pieRule: false },
      title: {
        en: 'Fast Kalah (6,3) Sharp Tactical Fight',
        'zh-TW': '快節奏 (6,3) 閃電對攻',
        'zh-CN': '快节奏 (6,3) 闪电对攻',
        ja: 'スピード戦 (6,3) 鋭い攻防',
        ko: '쾌속 (6,3) 전술 공방'
      },
      summary: {
        en: 'With 3 seeds per pit (36 total), S4 gives an immediate extra turn and empty-pit captures happen right away.',
        'zh-TW': '每洞 3 顆（共 36 顆）的快節奏變體：開局 S4 就能直入大洞，第 2 回合起就會爆發激烈的空洞攻防。',
        'zh-CN': '每洞 3 颗（共 36 颗）的快节奏变体：开局 S4 就能直入大洞，第 2 回合起就会爆发激烈的空洞攻防。'
      },
      moves: [3, 5, 2, 1, 4, 0]
    }
  ];

  // Validate & pre-filter moves against engine so every study item is 100% legal
  function getItems() {
    return ITEMS.map(item => {
      const startState = item.fen ? E.decodePosition(item.fen) : E.createInitialState(item.rules);
      const validMoves = [];
      let cur = startState;
      for (const mv of item.moves) {
        const next = E.applyMove(cur, mv);
        if (!next) break;
        validMoves.push(mv);
        cur = next;
      }
      return {
        ...item,
        startState,
        moves: validMoves,
        finalState: cur
      };
    });
  }

  return { ITEMS, getItems };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = MancalaClassics;
}
