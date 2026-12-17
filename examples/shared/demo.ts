import { createNDUI, type Theme, type UIEvent } from '@ndui/core';
import { createFlexLayoutProvider } from '@ndui/layout-flex';
import type { GlueLayer } from '@ndui/glue';

export type BackendKind = 'webgl' | 'claygl';
type ThemeName = 'dusk' | 'blood';
type ScreenName =
  | 'home'
  | 'levels'
  | 'hud'
  | 'leaderboard'
  | 'shop'
  | 'victory'
  | 'defeat'
  | 'community';

const THEMES: Record<ThemeName, Theme> = {
  dusk: {
    title: { color: '#f4f1ff' },
    accent: { color: '#7dd3fc' },
    muted: { color: '#9aa7c7' },
    gold: { color: '#fcd34d' }
  },
  blood: {
    title: { color: '#fff1e6' },
    accent: { color: '#fb923c' },
    muted: { color: '#d6a992' },
    gold: { color: '#fde68a' }
  }
};

const SKILLS: Record<string, { name: string; damage: number; cooldown: number }> = {
  'skill-slash': { name: '裂空斩', damage: 260, cooldown: 600 },
  'skill-fire': { name: '烈焰术', damage: 620, cooldown: 1800 },
  'skill-shield': { name: '守护之盾', damage: 0, cooldown: 1200 },
  'skill-dash': { name: '风暴突袭', damage: 420, cooldown: 1400 }
};

const SLOT_IDS = ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5', 'slot-6'];
const SLOT_TYPES = ['potion', 'mana', 'scroll', 'key', 'coin', 'gem'];
const QUEST_IDS = Array.from({ length: 8 }, (_, i) => `quest-${i}`);

const LEVEL_NAMES = [
  '迷雾入口',
  '月影小径',
  '断桥哨塔',
  '银铃林地',
  '树灵祭坛',
  '幽光沼泽',
  '沉睡石阵',
  '风蚀峡谷',
  '残月码头',
  '古树回廊',
  '镜湖祭台',
  '暗语密林',
  '暮色高台',
  '寒露矿洞',
  '断剑战场',
  '石像守卫',
  '星陨深坑',
  '王座前厅',
  '遗迹核心',
  '远古树灵之巅'
];

const SHOP_ITEMS = [
  { id: 'buy-1', name: '疾风之刃', price: 1200, currency: 'coin' as const },
  { id: 'buy-2', name: '烈焰核心', price: 900, currency: 'coin' as const },
  { id: 'buy-3', name: '守护者之盾', price: 800, currency: 'coin' as const },
  { id: 'buy-4', name: '生命药剂礼包', price: 120, currency: 'coin' as const },
  { id: 'buy-5', name: '魔力药剂礼包', price: 100, currency: 'coin' as const },
  { id: 'buy-6', name: '月影披风', price: 260, currency: 'gem' as const }
];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function formatTime(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface JoystickState {
  pointerId: number;
  cx: number;
  cy: number;
  heroX: number;
  heroY: number;
  sceneW: number;
  sceneH: number;
}

export async function startDemo(kind: BackendKind, glue: GlueLayer): Promise<void> {
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const ndui = createNDUI({
    glue,
    layout: createFlexLayoutProvider(),
    theme: THEMES.dusk,
    width: window.innerWidth,
    height: window.innerHeight,
    dpr
  });

  const state = {
    screen: 'home' as ScreenName,
    theme: 'dusk' as ThemeName,
    currency: { coins: 1280, gems: 42 },
    bestScore: 8420,
    level: {
      selected: 6,
      maxUnlocked: 6,
      total: 20,
      completed: [1, 2, 3, 4, 5] as number[],
      best: { 1: 6200, 2: 7050, 3: 7480, 4: 7920, 5: 8150 } as Record<number, number>,
      stars: { 1: 3, 2: 3, 3: 2, 4: 3, 5: 2 } as Record<number, number>,
      lastVictory: null as null | {
        level: number;
        stars: number;
        score: number;
        timeMs: number;
        coins: number;
        hp: number;
      },
      lastDefeat: null as null | {
        level: number;
        bossHp: number;
        maxHp: number;
        damage: number;
        message: string;
      }
    },
    battle: {
      active: false,
      player: { hp: 78, mp: 46 },
      boss: { hp: 3200, max: 5000 },
      damageDealt: 0,
      guard: 0,
      startTime: 0,
      nextBossAttackAt: 0,
      slots: [3, 2, 1, 1],
      selectedSlot: 'slot-1',
      cooldowns: new Map<string, number>(),
      cooldownText: new Map<string, string>()
    },
    shop: {
      owned: new Set<string>()
    },
    questScroll: 0,
    selectedQuest: -1,
    joystick: null as JoystickState | null
  };

  const CURRENCY_IDS: Record<ScreenName, [string, string] | null> = {
    home: ['home-coins', 'home-gems'],
    levels: ['levels-coins', 'levels-gems'],
    hud: ['coin-count', 'gem-count'],
    leaderboard: ['lb-coins', 'lb-gems'],
    shop: ['shop-coins', 'shop-gems'],
    community: ['cm-coins', 'cm-gems'],
    victory: null,
    defeat: null
  };

  function screenToastId(): string | null {
    switch (state.screen) {
      case 'hud':
        return 'toast';
      case 'home':
        return 'home-toast';
      case 'levels':
        return 'levels-toast';
      case 'shop':
        return 'shop-toast';
      case 'community':
        return 'community-toast';
      default:
        return null;
    }
  }

  function toast(message: string): void {
    const id = screenToastId();
    if (id) ndui.setText(id, message);
  }

  function syncCurrency(): void {
    const ids = CURRENCY_IDS[state.screen];
    if (!ids) return;
    ndui.setText(ids[0], state.currency.coins.toLocaleString('en-US'));
    ndui.setText(ids[1], String(state.currency.gems));
  }

  // ---------- Battle ----------
  function formatSlotCount(index: number): string {
    if (SLOT_TYPES[index] === 'coin') return state.currency.coins.toLocaleString('en-US');
    if (SLOT_TYPES[index] === 'gem') return String(state.currency.gems);
    return String(state.battle.slots[index]);
  }

  function syncSlot(index: number): void {
    const id = SLOT_IDS[index];
    ndui.setText(`${id}-count`, formatSlotCount(index));
    const count = state.battle.slots[index];
    const dim = index < 4 && count <= 0;
    ndui.setStyle(`${id}-icon`, { opacity: dim ? 0.3 : 1 });
  }

  function syncBars(): void {
    const b = state.battle;
    ndui.setStyle('hp-fill', { width: `${b.player.hp}%` });
    ndui.setStyle('mp-fill', { width: `${b.player.mp}%` });
    ndui.setStyle('boss-fill', { width: `${(b.boss.hp / b.boss.max) * 100}%` });
    ndui.setText('boss-phase', b.boss.hp <= b.boss.max * 0.4 ? 'PHASE 2' : 'PHASE 1');
  }

  function selectSlot(slotId: string): void {
    state.battle.selectedSlot = slotId;
    for (const id of SLOT_IDS) ndui.setSelected(id, id === slotId);
  }

  function resetBattle(): void {
    const b = state.battle;
    b.active = false;
    b.player.hp = 78;
    b.player.mp = 46;
    b.boss.hp = 3200;
    b.damageDealt = 0;
    b.guard = 0;
    b.slots = [3, 2, 1, 1];
    b.selectedSlot = 'slot-1';
    b.cooldowns.clear();
    b.cooldownText.clear();
    state.questScroll = 0;
    state.selectedQuest = -1;
    state.joystick = null;
  }

  function syncBattleUI(): void {
    const b = state.battle;
    syncBars();
    for (let i = 0; i < SLOT_IDS.length; i++) syncSlot(i);
    for (const id of SLOT_IDS) ndui.setSelected(id, id === b.selectedSlot);
    ndui.setText('toast', '击败远古树灵！');
    ndui.setText('quest-hint', 'TRACKING');
    ndui.setStyle('quest-list-inner', { top: 0 });
    for (let i = 0; i < QUEST_IDS.length; i++) {
      ndui.setStyle(QUEST_IDS[i], { color: '#4a3420', fontWeight: 400 });
    }
    ndui.setText('theme-label', state.theme === 'dusk' ? 'DUSK' : 'BLOOD');
  }

  function startBattleScreen(): void {
    resetBattle();
    void showScreen('hud');
  }

  function finishVictory(): void {
    const b = state.battle;
    if (!b.active) return;
    b.active = false;
    const level = state.level.selected;
    const hp = b.player.hp;
    const elapsed = Math.max(1000, performance.now() - b.startTime);
    const stars = hp >= 70 ? 3 : hp >= 35 ? 2 : 1;
    const score = 4200 + hp * 45 + Math.max(0, 1200 - Math.floor(elapsed / 100));
    const coins = 100 + level * 20;
    state.currency.coins += coins;
    state.bestScore = Math.max(state.bestScore, score);
    state.level.best[level] = Math.max(state.level.best[level] ?? 0, score);
    state.level.stars[level] = Math.max(state.level.stars[level] ?? 0, stars);
    if (!state.level.completed.includes(level)) state.level.completed.push(level);
    state.level.maxUnlocked = Math.min(
      state.level.total,
      Math.max(state.level.maxUnlocked, level + 1)
    );
    state.level.lastVictory = { level, stars, score, timeMs: elapsed, coins, hp };
    void showScreen('victory');
  }

  function finishDefeat(message: string): void {
    const b = state.battle;
    if (!b.active) return;
    b.active = false;
    state.level.lastDefeat = {
      level: state.level.selected,
      bossHp: b.boss.hp,
      maxHp: b.boss.max,
      damage: b.damageDealt,
      message
    };
    void showScreen('defeat');
  }

  function damageBoss(amount: number, source: string): void {
    const b = state.battle;
    const actual = Math.min(amount, b.boss.hp);
    b.boss.hp -= actual;
    b.damageDealt += actual;
    syncBars();
    if (b.boss.hp <= 0) {
      finishVictory();
      return;
    }
    toast(`${source}命中，造成 ${actual} 点伤害！`);
  }

  function useSlot(slotId: string): void {
    const index = SLOT_IDS.indexOf(slotId);
    if (index < 0) return;
    selectSlot(slotId);
    const type = SLOT_TYPES[index];
    const b = state.battle;
    const count = b.slots[index];

    if (type === 'potion') {
      if (count <= 0) return void toast('生命药水已用完。');
      if (b.player.hp >= 100) return void toast('生命值已满。');
      b.player.hp = Math.min(100, b.player.hp + 18);
      b.slots[index]--;
      syncBars();
      syncSlot(index);
      toast('使用生命药水，恢复 18 点生命。');
      return;
    }
    if (type === 'mana') {
      if (count <= 0) return void toast('魔力药水已用完。');
      if (b.player.mp >= 100) return void toast('魔力值已满。');
      b.player.mp = Math.min(100, b.player.mp + 25);
      b.slots[index]--;
      syncBars();
      syncSlot(index);
      toast('使用魔力药水，恢复 25 点魔力。');
      return;
    }
    if (type === 'scroll') {
      if (count <= 0) return void toast('火焰卷轴已经用完了。');
      b.slots[index]--;
      syncSlot(index);
      damageBoss(260, '火焰卷轴');
      return;
    }
    if (type === 'key') {
      toast('沉重的铁钥匙在月光下微微发光。');
      return;
    }
    if (type === 'coin') {
      toast('金币在月光下闪闪发亮。');
      return;
    }
    toast('月石碎片散发着柔和的光芒，宝库仍未开启。');
  }

  function castSkill(skillId: string): void {
    const skill = SKILLS[skillId];
    if (!skill) return;
    const b = state.battle;
    const now = performance.now();
    const readyAt = b.cooldowns.get(skillId) ?? 0;
    if (now < readyAt) {
      toast(`${skill.name}还在冷却中。`);
      return;
    }
    b.cooldowns.set(skillId, now + skill.cooldown);
    ndui.setVisible(`${skillId}-cd`, true);
    const label = (skill.cooldown / 1000).toFixed(1);
    b.cooldownText.set(skillId, label);
    ndui.setText(`${skillId}-cd-text`, label);
    if (skill.damage > 0) {
      damageBoss(skill.damage, skill.name);
    } else {
      b.guard = 1;
      toast('守护之盾已展开，将格挡下一次重击！');
    }
  }

  function updateCooldowns(now: number): void {
    if (state.screen !== 'hud') return;
    const b = state.battle;
    if (b.cooldowns.size === 0) return;
    for (const [skillId, readyAt] of [...b.cooldowns]) {
      const remaining = readyAt - now;
      if (remaining <= 0) {
        b.cooldowns.delete(skillId);
        b.cooldownText.delete(skillId);
        ndui.setVisible(`${skillId}-cd`, false);
        continue;
      }
      const label = (remaining / 1000).toFixed(1);
      if (b.cooldownText.get(skillId) !== label) {
        b.cooldownText.set(skillId, label);
        ndui.setText(`${skillId}-cd-text`, label);
      }
    }
  }

  function updateBattleTick(now: number): void {
    const b = state.battle;
    if (state.screen !== 'hud' || !b.active) return;
    if (now < b.nextBossAttackAt) return;
    b.nextBossAttackAt = now + 2800;
    if (b.guard > 0) {
      b.guard--;
      toast('守护之盾挡下了树灵的重击！');
      return;
    }
    b.player.hp = Math.max(0, b.player.hp - 14);
    syncBars();
    if (b.player.hp <= 0) {
      finishDefeat('远古树灵的根须吞没了你的身影……调整装备后再来挑战！');
      return;
    }
    toast('远古树灵重击造成 14 点伤害！');
  }

  function selectQuest(questId: string): void {
    const index = QUEST_IDS.indexOf(questId);
    if (index < 0) return;
    state.selectedQuest = index;
    for (let i = 0; i < QUEST_IDS.length; i++) {
      const id = QUEST_IDS[i];
      const selected = i === index;
      ndui.setStyle(id, {
        color: selected ? '#7c2d12' : '#4a3420',
        fontWeight: selected ? 800 : 400
      });
    }
    const label = ndui.getNode(questId)?.text ?? '';
    ndui.setText('quest-hint', `TRACKING #${index + 1}`);
    toast(`追踪任务：${label}`);
  }

  function scrollQuests(delta: number): void {
    ndui.layout();
    const viewport = ndui.getRect('quest-viewport');
    const inner = ndui.getRect('quest-list-inner');
    if (!viewport || !inner) return;
    const max = Math.max(0, inner.height - viewport.height);
    state.questScroll = clamp(state.questScroll + delta, 0, max);
    ndui.setStyle('quest-list-inner', { top: -state.questScroll });
    ndui.setText(
      'quest-hint',
      max > 0 ? `${Math.round(state.questScroll)}/${Math.round(max)}` : 'TRACKING'
    );
  }

  function toggleTheme(): void {
    state.theme = state.theme === 'dusk' ? 'blood' : 'dusk';
    ndui.setTheme(THEMES[state.theme]);
    ndui.setText('theme-label', state.theme === 'dusk' ? 'DUSK' : 'BLOOD');
    toast(state.theme === 'dusk' ? '主题：月夜' : '主题：血月');
  }

  function openSettings(): void {
    toast('设置面板开发中。');
  }

  function joystickDown(event: UIEvent): void {
    if (state.joystick) return;
    const base = ndui.getRect('joystick');
    const hero = ndui.getRect('hero-token');
    const scene = ndui.getRect('scene-area');
    if (!base || !hero || !scene) return;
    ndui.setPointerCapture(event.pointerId, 'joystick');
    state.joystick = {
      pointerId: event.pointerId,
      cx: base.x + base.width / 2,
      cy: base.y + base.height / 2,
      heroX: hero.x - scene.x,
      heroY: hero.y - scene.y,
      sceneW: scene.width,
      sceneH: scene.height
    };
  }

  function joystickMove(event: UIEvent): void {
    const joy = state.joystick;
    if (!joy || joy.pointerId !== event.pointerId) return;
    let dx = event.x - joy.cx;
    let dy = event.y - joy.cy;
    const maxR = 34;
    const len = Math.hypot(dx, dy);
    if (len > maxR) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    ndui.setStyle('joystick-thumb', { left: 30 + dx, top: 30 + dy });
    const left = clamp(joy.heroX + dx * 1.6, 0, Math.max(0, joy.sceneW - 64));
    const top = clamp(joy.heroY + dy * 1.6, 0, Math.max(0, joy.sceneH - 80));
    ndui.setStyle('hero-token', { left, top });
  }

  function joystickEnd(event: UIEvent): void {
    if (!state.joystick || state.joystick.pointerId !== event.pointerId) return;
    state.joystick = null;
    ndui.releasePointerCapture(event.pointerId);
    ndui.setStyle('joystick-thumb', { left: 30, top: 30 });
  }

  // ---------- Levels ----------
  function applyLevelInfo(): void {
    const lv = state.level;
    const n = lv.selected;
    const locked = n > lv.maxUnlocked;
    ndui.setText('level-info-title', `第 ${n} 关`);
    ndui.setText('level-info-name', LEVEL_NAMES[n - 1]);
    ndui.setText(
      'level-info-desc',
      `穿越${LEVEL_NAMES[n - 1]}，击败盘踞在遗迹中的守卫，夺回失落的月光碎片。`
    );
    const best = lv.best[n] ?? 0;
    ndui.setText('level-best', best > 0 ? `最佳分数 ${best.toLocaleString('en-US')}` : '尚未挑战');
    const stars = lv.stars[n] ?? 0;
    for (let i = 1; i <= 3; i++) {
      ndui.setStyle(`level-star-${i}`, { opacity: i <= stars ? 1 : 0.25 });
    }
    const badge = locked
      ? 'level-dot-locked'
      : lv.completed.includes(n)
        ? 'level-dot-done'
        : 'level-dot-current';
    const badgeHandle = ndui.getTexture(`assets/${badge}.png`);
    if (badgeHandle) ndui.setTexture('level-info-badge', badgeHandle);
    ndui.setText('start-level-label', locked ? '尚未解锁' : '开始挑战');
  }

  function applyLevelState(): void {
    const lv = state.level;
    for (let i = 1; i <= lv.total; i++) {
      const id = `level-${i}`;
      const done = lv.completed.includes(i);
      const locked = i > lv.maxUnlocked;
      const current = !done && !locked;
      const ref = done
        ? 'assets/level-dot-done.png'
        : current
          ? 'assets/level-dot-current.png'
          : 'assets/level-dot-locked.png';
      const handle = ndui.getTexture(ref);
      if (handle) ndui.setTexture(id, handle);
      ndui.setSelected(id, i === lv.selected);
      ndui.setStyle(`level-${i}-num`, {
        color: locked ? '#94a3b8' : done ? '#ecfdf5' : '#ffffff'
      });
    }
    ndui.setText('levels-progress', `共 ${lv.total} 关 · 已通关 ${lv.completed.length} 关`);
    applyLevelInfo();
  }

  function selectLevel(levelId: string): void {
    const n = Number(levelId.replace('level-', ''));
    if (!Number.isInteger(n) || n < 1 || n > state.level.total) return;
    if (n > state.level.maxUnlocked) {
      ndui.setText('levels-toast', `第 ${n} 关尚未解锁，先通关前面的关卡吧`);
      return;
    }
    state.level.selected = n;
    applyLevelState();
    ndui.setText('levels-toast', `已选择 第 ${n} 关 · ${LEVEL_NAMES[n - 1]}`);
  }

  // ---------- Shop ----------
  function applyShopItem(index: number): void {
    const item = SHOP_ITEMS[index];
    const owned = state.shop.owned.has(item.id);
    ndui.setDisabled(item.id, owned);
    ndui.setText(`${item.id}-label`, owned ? '已拥有' : '购买');
    ndui.setStyle(item.id, { opacity: owned ? 0.6 : 1 });
  }

  function applyShopState(): void {
    for (let i = 0; i < SHOP_ITEMS.length; i++) applyShopItem(i);
  }

  function buyItem(buttonId: string): void {
    const index = SHOP_ITEMS.findIndex((item) => item.id === buttonId);
    if (index < 0) return;
    const item = SHOP_ITEMS[index];
    if (state.shop.owned.has(item.id)) return;
    const balance = item.currency === 'coin' ? state.currency.coins : state.currency.gems;
    if (balance < item.price) {
      ndui.setText(
        'shop-toast',
        `${item.currency === 'coin' ? '金币' : '月石'}不足，无法购买${item.name}`
      );
      return;
    }
    if (item.currency === 'coin') state.currency.coins -= item.price;
    else state.currency.gems -= item.price;
    state.shop.owned.add(item.id);
    syncCurrency();
    applyShopItem(index);
    ndui.setText('shop-toast', `购买成功：${item.name}`);
  }

  function weeklyDeal(): void {
    ndui.setText('shop-toast', '月影限定礼包即将上架，敬请期待。');
  }

  function postMoment(): void {
    ndui.setText('community-toast', '动态发布功能开发中，先在游戏里大展身手吧！');
  }

  // ---------- Screen management ----------
  let loadSeq = 0;

  function applyScreenState(name: ScreenName): void {
    switch (name) {
      case 'home':
        syncCurrency();
        ndui.setText('home-best', `BEST ${state.bestScore.toLocaleString('en-US')}`);
        break;
      case 'levels':
        syncCurrency();
        applyLevelState();
        ndui.setText('levels-toast', '选择关卡后点击开始挑战');
        break;
      case 'leaderboard':
        syncCurrency();
        ndui.setText('lb-me-score', state.bestScore.toLocaleString('en-US'));
        break;
      case 'shop':
        syncCurrency();
        applyShopState();
        ndui.setText('shop-toast', '选择商品进行兑换');
        break;
      case 'community':
        syncCurrency();
        ndui.setText('community-toast', '分享你的高光时刻');
        break;
      case 'hud': {
        const now = performance.now();
        state.battle.active = true;
        state.battle.startTime = now;
        state.battle.nextBossAttackAt = now + 3000;
        syncBattleUI();
        break;
      }
      case 'victory': {
        const v = state.level.lastVictory;
        if (!v) break;
        ndui.setText('victory-level', `第 ${v.level} 关 · ${LEVEL_NAMES[v.level - 1]}`);
        ndui.setText('victory-score', v.score.toLocaleString('en-US'));
        ndui.setText('victory-time', formatTime(v.timeMs));
        ndui.setText('victory-hp', `${Math.round(v.hp)}%`);
        ndui.setText('victory-coins', `+${v.coins}`);
        for (let i = 1; i <= 3; i++) {
          ndui.setStyle(`victory-star-${i}`, { opacity: i <= v.stars ? 1 : 0.2 });
        }
        break;
      }
      case 'defeat': {
        const d = state.level.lastDefeat;
        if (!d) break;
        ndui.setText('defeat-level', `第 ${d.level} 关 · ${LEVEL_NAMES[d.level - 1]}`);
        ndui.setText('defeat-message', d.message);
        ndui.setText('defeat-boss-hp', `${Math.round(d.bossHp)} / ${d.maxHp}`);
        ndui.setText('defeat-damage', String(d.damage));
        break;
      }
    }
  }

  async function showScreen(name: ScreenName): Promise<void> {
    const seq = ++loadSeq;
    state.screen = name;
    await ndui.load(`/${name}.xml`);
    if (seq !== loadSeq) return;
    applyScreenState(name);
    ndui.render({ force: true, time: performance.now() });
  }

  function nextLevel(): void {
    const last = state.level.lastVictory;
    if (!last) return;
    if (last.level >= state.level.total) {
      void showScreen('levels');
      return;
    }
    state.level.selected = Math.min(state.level.total, last.level + 1);
    startBattleScreen();
  }

  glue.onCallback(({ action, event }) => {
    switch (action) {
      case 'startGame':
      case 'openLevels':
        void showScreen('levels');
        break;
      case 'openLeaderboard':
        void showScreen('leaderboard');
        break;
      case 'openShop':
        void showScreen('shop');
        break;
      case 'openCommunity':
        void showScreen('community');
        break;
      case 'backHome':
        void showScreen('home');
        break;
      case 'selectLevel':
        selectLevel(event.currentTarget.id);
        break;
      case 'startLevel':
        if (state.level.selected <= state.level.maxUnlocked) startBattleScreen();
        break;
      case 'nextLevel':
        nextLevel();
        break;
      case 'retryLevel':
        startBattleScreen();
        break;
      case 'castSkill':
        castSkill(event.currentTarget.id);
        break;
      case 'useSlot':
        useSlot(event.currentTarget.id);
        break;
      case 'selectQuest':
        selectQuest(event.currentTarget.id);
        break;
      case 'questScrollUp':
        scrollQuests(-44);
        break;
      case 'questScrollDown':
        scrollQuests(44);
        break;
      case 'toggleTheme':
        toggleTheme();
        break;
      case 'openSettings':
        openSettings();
        break;
      case 'surrender':
        finishDefeat('你选择了撤退，调整状态后再来挑战吧。');
        break;
      case 'joystickDown':
        joystickDown(event);
        break;
      case 'joystickMove':
        joystickMove(event);
        break;
      case 'joystickUp':
        joystickEnd(event);
        break;
      case 'joystickCancel':
        joystickEnd(event);
        break;
      case 'buyItem':
        buyItem(event.currentTarget.id);
        break;
      case 'weeklyDeal':
        weeklyDeal();
        break;
      case 'postMoment':
        postMoment();
        break;
    }
  });

  await showScreen('home');

  window.addEventListener('resize', () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    ndui.resize(window.innerWidth, window.innerHeight, dpr);
  });

  let running = true;
  const frame = () => {
    if (!running) return;
    const now = performance.now();
    updateCooldowns(now);
    updateBattleTick(now);
    ndui.render({ time: now });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  (window as unknown as Record<string, unknown>).__NDUI_DEMO__ = {
    ndui,
    glue,
    kind,
    state,
    showScreen,
    stop: () => {
      running = false;
      ndui.destroy();
      glue.destroy();
    }
  };
}

function showError(error: unknown): void {
  console.error(error);
  const pre = document.createElement('pre');
  pre.id = 'demo-error';
  pre.style.cssText =
    'position:fixed;left:16px;top:16px;right:16px;z-index:99;padding:14px;border-radius:10px;background:#2a0f1a;color:#fecdd3;font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap;';
  pre.textContent = `NDUI demo failed:\n${error instanceof Error ? error.stack ?? error.message : String(error)}`;
  document.body.appendChild(pre);
}

export function bootDemo(kind: BackendKind, glue: GlueLayer): void {
  startDemo(kind, glue).catch(showError);
}
