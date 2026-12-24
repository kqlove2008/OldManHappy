// 账号虚拟形象（真实 3D 人物模型）：前后端共用。
// 模型为 CC0/MIT 示例工程中使用的 Ready Player Me 人物 GLB（public/models/avatars/*.glb），
// 大厅用 Three.js 实时加载真实 3D 模型，游戏内头像由同一模型离屏渲染生成（public/avatars/*.png）。
export const AVATARS = [
  { id: 'boy_sunny', emoji: '😎', name: '阳光男孩', gender: 'm' },
  { id: 'boy_chill', emoji: '🧢', name: '沉稳型男', gender: 'm' },
  { id: 'boy_hipster', emoji: '🧔', name: '雅痞帅哥', gender: 'm' },
  { id: 'boy_beanie', emoji: '🕶️', name: '墨镜潮男', gender: 'm' },
  { id: 'boy_uncle', emoji: '🧣', name: '红帽大叔', gender: 'm' },
  { id: 'girl_pink', emoji: '🎀', name: '粉发甜心', gender: 'f' },
  { id: 'girl_blue', emoji: '💙', name: '蓝发酷妹', gender: 'f' },
  { id: 'girl_elegant', emoji: '🌹', name: '金发女神', gender: 'f' },
  { id: 'girl_arts', emoji: '👓', name: '文艺学姐', gender: 'f' },
  { id: 'girl_punk', emoji: '💚', name: '青发酷姐', gender: 'f' }
];

export const DEFAULT_AVATAR = AVATARS[0].id;
export const BOT_AVATAR = { id: 'bot', emoji: '🤖', name: '智能陪练' };

// 旧存档头像 id 兼容迁移 → 当前 3D 人物
export const LEGACY_AVATAR_MAP = {
  tiger: 'boy_sunny', panda: 'girl_pink', fox: 'girl_blue', rabbit: 'girl_elegant',
  frog: 'boy_chill', monkey: 'boy_hipster', lion: 'boy_hipster', koala: 'girl_blue',
  penguin: 'boy_chill', unicorn: 'girl_pink', whale: 'girl_elegant', dragon: 'boy_sunny',
  bot: 'boy_sunny',
  // 中间版本头像 id
  boy_cool: 'boy_chill', boy_gentle: 'boy_hipster', boy_idol: 'boy_sunny', boy_ceo: 'boy_chill',
  boy_sport: 'boy_sunny', girl_sweet: 'girl_pink', girl_energetic: 'girl_blue',
  girl_cool: 'girl_blue', girl_fairy: 'girl_elegant', girl_student: 'girl_elegant',
  boy_glasses: 'boy_sunny', boy_scholar: 'boy_chill', boy_backpack: 'boy_hipster',
  girl_bob: 'girl_pink', girl_headset: 'girl_blue', girl_travel: 'girl_elegant'
};

export function canonicalAvatarId(id) {
  if (AVATARS.some((a) => a.id === id)) return id;
  if (LEGACY_AVATAR_MAP[id]) return LEGACY_AVATAR_MAP[id];
  return DEFAULT_AVATAR;
}

export function normalizeAvatar(id) {
  return canonicalAvatarId(id);
}

export function isAvatar(id) {
  return AVATARS.some((a) => a.id === id);
}

export function avatarById(id) {
  const cid = canonicalAvatarId(id);
  return AVATARS.find((a) => a.id === cid) || AVATARS[0];
}

export function avatarImgUrl(id) {
  return `avatars/${canonicalAvatarId(id)}.png`;
}

export function avatarImgTag(id, cls = '') {
  const a = avatarById(id);
  return `<img class="av3d${cls ? ' ' + cls : ''}" src="avatars/${a.id}.png" alt="${a.name}" draggable="false" loading="lazy">`;
}

// 未选择形象时按用户名稳定分配一个默认 3D 形象
export function defaultAvatarForName(name) {
  const s = String(name || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATARS[h % AVATARS.length].id;
}

export function resolveAvatar(id, name) {
  if (isAvatar(id)) return id;
  if (LEGACY_AVATAR_MAP[id]) return LEGACY_AVATAR_MAP[id];
  return defaultAvatarForName(name);
}
