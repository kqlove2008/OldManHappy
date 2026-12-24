// 电脑玩家（机器人）等级与撒币积分：按名字稳定生成，等级越高 AI 越聪明。
// 结算是会继续涨经验/等级/撒币，不再是永远 Lv.1 / 0 积分。
import { EXP_PER_LEVEL } from '../public/shared/progression.js';

function hashStr(s) {
  let h = 2166136261;
  const str = String(s || 'bot');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function botLevelFor(name) {
  // 3 ~ 18 级：新手陪练到牌桌老手都有
  return 3 + (hashStr('lv|' + name) % 16);
}

export function botProfileFor(name) {
  const level = botLevelFor(name);
  const exp = (level - 1) * EXP_PER_LEVEL + (hashStr('exp|' + name) % Math.max(1, EXP_PER_LEVEL - 8));
  const coins = 1800 + level * 760 + (hashStr('coin|' + name) % 900);
  return { level, exp, coins };
}
