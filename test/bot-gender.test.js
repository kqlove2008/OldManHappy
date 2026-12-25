import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/game.js';
import { avatarById, AVATARS } from '../public/shared/avatars.js';
import { CHARACTERS, characterGender } from '../public/shared/characters.js';

test('character gender metadata exists for every character and matches suffix', () => {
  for (const c of CHARACTERS) {
    assert.ok(c.gender === 'm' || c.gender === 'f', `${c.id} missing gender`);
    assert.equal(c.gender, c.id.endsWith('_female') ? 'f' : 'm');
    assert.equal(characterGender(c.id), c.gender);
  }
  assert.equal(CHARACTERS.filter((c) => c.gender === 'm').length, CHARACTERS.length / 2);
});

test('doudizhu bots always pair avatar gender with matching voice-character gender', () => {
  for (let round = 0; round < 80; round++) {
    const room = new Room();
    for (let i = 0; i < 2; i++) {
      const bot = room.addBot(`测试机器人${round}-${i}`);
      assert.ok(bot);
      const avatarGender = avatarById(bot.avatar).gender;
      assert.equal(characterGender(bot.character), avatarGender, `bot ${bot.name}: avatar=${bot.avatar}(${avatarGender}) voice=${bot.character}(${characterGender(bot.character)})`);
      assert.ok(AVATARS.some((a) => a.id === bot.avatar));
    }
    const [b1, b2] = room.players;
    assert.notEqual(b1.avatar, b2.avatar);
    assert.notEqual(b1.character, b2.character);
  }
});

test('bot gender matching also respects characters/avatars already used by humans', () => {
  for (let round = 0; round < 30; round++) {
    const room = new Room();
    const humanAvatar = AVATARS[round % AVATARS.length];
    room.players.push({
      id: 'human',
      name: '真人',
      seat: 0,
      isBot: false,
      avatar: humanAvatar.id,
      character: humanAvatar.gender === 'f' ? 'tianjin_female' : 'tianjin_male'
    });
    const bot = room.addBot('占位机器人' + round);
    assert.ok(bot);
    assert.notEqual(bot.avatar, humanAvatar.id);
    assert.equal(characterGender(bot.character), avatarById(bot.avatar).gender);
    assert.notEqual(bot.character, humanAvatar.gender === 'f' ? 'tianjin_female' : 'tianjin_male');
  }
});
