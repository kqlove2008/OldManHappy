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

test.after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});
