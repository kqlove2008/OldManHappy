import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-users-'));
process.env.DDZ_DATA_DIR = dir;
const users = await import('../server/users.js');

test('账号：注册、登录、Token、角色与结算持久化', () => {
  const { user, token } = users.registerUser({
    username: '小明',
    password: '1234',
    character: 'dongbei_female',
    nickname: '明哥'
  });
  assert.equal(user.level, 1);
  assert.equal(user.coins, 10000);
  assert.equal(user.character, 'dongbei_female');
  assert.equal(users.publicUser(user).nickname, '明哥');
  assert.ok(token);
  assert.equal(users.publicUser(user).hash, undefined, '公开用户不应包含密码哈希');

  assert.throws(() => users.registerUser({ username: '小明', password: '1234' }), /已经被注册/);
  assert.throws(() => users.loginUser({ username: '小明', password: 'wrong' }), /用户名或密码错误/);

  const login = users.loginUser({ username: '小明', password: '1234' });
  assert.equal(users.findByToken(login.token).id, user.id);
  assert.equal(users.findByToken('bad-token'), null);

  const updated = users.setUserCharacter(user.id, 'tianjin_male');
  assert.equal(updated.character, 'tianjin_male');

  const renamed = users.setUserNickname(user.id, '新昵称');
  assert.equal(renamed.nickname, '新昵称');
  assert.equal(users.publicUser(renamed).nickname, '新昵称');
  assert.throws(() => users.setUserNickname(user.id, ''));

  const { user: after, progress } = users.applyGameResult(updated, {
    delta: 3,
    won: true,
    multiplier: 2,
    spring: false
  });
  assert.equal(progress.coinDelta, 300);
  assert.equal(after.coins, 10300);
  assert.equal(after.games, 1);
  assert.equal(after.wins, 1);

  const disk = JSON.parse(fs.readFileSync(path.join(dir, 'users.json'), 'utf8'));
  assert.equal(disk.users.length, 1);
  assert.equal(disk.users[0].character, 'tianjin_male');
  assert.equal(disk.users[0].nickname, '新昵称');
  assert.equal(disk.users[0].coins, 10300);
  assert.ok(!('password' in disk.users[0]), '不应明文保存密码');

  users.logoutUser(after.id);
  assert.equal(users.findByToken(login.token), null);
});

test('卡背：默认卡背、成就升级解锁与装备持久化', () => {
  const { user } = users.registerUser({ username: '牌背测试', password: '1234', character: 'dongbei_male' });
  assert.equal(users.publicUser(user).cardBack, 'wasteland');
  assert.deepEqual(users.publicUser(user).unlockedBacks, ['wasteland']);
  assert.equal(users.setUserCardBack(user.id, 'phoenix').ok, false);
  assert.equal(users.setUserCardBack(user.id, 'nope').ok, false);

  let latest = user;
  for (let i = 0; i < 10; i++) {
    const res = users.applyGameResult(latest, {
      delta: i % 2 ? 1 : -1,
      won: i < 3 || i === 9,
      role: i % 2 ? 'peasant' : 'landlord',
      multiplier: 2,
      spring: false,
      bombs: i === 0 ? 2 : 0,
      rockets: 0
    });
    latest = res.user;
  }
  const pub = users.publicUser(latest);
  assert.equal(pub.cardStats.ddzGames, 10);
  assert.equal(pub.cardStats.ddzWins, 4);
  assert.ok(pub.cardStats.ddzBestStreak >= 2);
  assert.equal(pub.cardStats.ddzBombs, 2);
  assert.ok(pub.unlockedBacks.includes('zuldazar'));
  assert.ok(!pub.unlockedBacks.includes('phoenix'));
  latest = users.applyGameResult(latest, {
    delta: 1, won: true, role: 'landlord', multiplier: 2, spring: false, bombs: 3, rockets: 1
  }).user;
  assert.ok(users.publicUser(latest).unlockedBacks.includes('phoenix'));
  assert.equal(users.publicUser(latest).cardBack, 'wasteland');
  assert.equal(users.setUserCardBack(latest.id, 'zuldazar').ok, true);

  const { user: afterGz, newlyUnlocked } = users.recordCardGameResult(latest, { game: 'gongzhu', won: true });
  assert.equal(users.publicUser(afterGz).cardStats.gzGames, 1);
  assert.equal(users.publicUser(afterGz).cardStats.gzWins, 1);
  assert.ok(Array.isArray(newlyUnlocked));
  const picked = users.publicUser(users.setUserCardBack(afterGz.id, 'zuldazar').user);
  assert.equal(picked.cardBack, 'zuldazar');
  // 重新读取账号后设置仍保留
  const disk = JSON.parse(fs.readFileSync(path.join(dir, 'users.json'), 'utf8'));
  assert.equal(disk.users.find((u) => u.id === afterGz.id).cardBack, 'zuldazar');
});

test.after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});
