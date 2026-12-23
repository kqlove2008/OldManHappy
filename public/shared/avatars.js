// 账号虚拟形象（头像）配置：前后端共用
export const AVATARS = [
  { id: 'tiger', emoji: '🐯', name: '小虎' },
  { id: 'panda', emoji: '🐼', name: '团团' },
  { id: 'fox', emoji: '🦊', name: '阿狸' },
  { id: 'rabbit', emoji: '🐰', name: '兔兔' },
  { id: 'frog', emoji: '🐸', name: '呱呱' },
  { id: 'monkey', emoji: '🐵', name: '猴哥' },
  { id: 'lion', emoji: '🦁', name: '狮王' },
  { id: 'koala', emoji: '🐨', name: '考拉' },
  { id: 'penguin', emoji: '🐧', name: '企鹅' },
  { id: 'unicorn', emoji: '🦄', name: '独角兽' },
  { id: 'whale', emoji: '🐳', name: '鲸鱼' },
  { id: 'dragon', emoji: '🐲', name: '小龙' }
];

export const DEFAULT_AVATAR = AVATARS[0].id;
export const BOT_AVATAR = { id: 'bot', emoji: '🤖', name: '机器人' };

export function normalizeAvatar(id) {
  return AVATARS.some((a) => a.id === id) ? id : DEFAULT_AVATAR;
}

export function isAvatar(id) {
  return AVATARS.some((a) => a.id === id);
}

export function avatarById(id) {
  if (id === 'bot') return BOT_AVATAR;
  return AVATARS.find((a) => a.id === id) || AVATARS[0];
}

// 未选择形象时按用户名稳定分配一个默认 3D 形象，避免所有玩家都一样
export function defaultAvatarForName(name) {
  const s = String(name || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATARS[h % AVATARS.length].id;
}

export function resolveAvatar(id, name) {
  return isAvatar(id) ? id : defaultAvatarForName(name);
}
