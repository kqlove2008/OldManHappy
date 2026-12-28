import {
  createDeck,
  shuffle,
  sortHand,
  analyze,
  beats,
  isBomb,
  suggestPlay,
  TYPE_NAMES
} from '../public/shared/rules.js';
import { chooseBid, chooseBotPlay } from './bot.js';
import { botProfileFor } from './bot-profile.js';
import {
  CHARACTERS,
  characterLine,
  DEFAULT_CHARACTER,
  normalizeCharacter,
  pickCharacterForGender
} from '../public/shared/characters.js';
import { applyProgress, INITIAL_COINS, levelFromExp } from '../public/shared/progression.js';
import { AVATARS, DEFAULT_AVATAR, avatarById, normalizeAvatar, resolveAvatar } from '../public/shared/avatars.js';
import { applyGameResult, publicUser } from './users.js';

const BID_SECONDS = 30;
const PLAY_SECONDS = 45;

let roomSeq = 0;

export class Room {
  constructor() {
    this.id = ++roomSeq;
    this.players = [];
    this.phase = 'waiting';
    this.closed = false;
    this.logs = [];
    this.turn = null;
    this.deadline = null;
    this.landlord = null;
    this.bottom = [];
    this.baseScore = 0;
    this.multiplier = 1;
    this.lastPlay = null;
    this.passCount = 0;
    this.trick = [null, null, null];
    this.highestBid = { seat: -1, value: 0 };
    this.bidOrder = [];
    this.bidIndex = 0;
    this.result = null;
    this.bombsBySeat = [0, 0, 0];
    this.rocketsBySeat = [0, 0, 0];
    this.turnTimer = null;
    this.botReadyTimer = null;
    this.nudgeTimer = null;
    this.botVoiceTimers = [];
    this.botVoiceAt = 0;
    this.tableNo = 0;
    this.botRequest = null;
    this.onTableChanged = null;
    this.fastAuto = false;
  }

  get humans() {
    return this.players.filter((p) => !p.isBot && p.ws);
  }

  addHuman(ws, seatOption = null) {
    if (this.players.length >= 3) return false;
    const seat = Number.isInteger(seatOption) ? seatOption : this.freeSeat();
    if (seat < 0 || seat > 2 || this.players.some((p) => p.seat === seat)) return false;
    const p = {
      id: ws.meta.id,
      name: ws.meta.name,
      seat,
      ws,
      isBot: false,
      connected: true,
      hand: [],
      score: 0,
      bid: null,
      ready: false,
      playCount: 0,
      lastVoiceAt: 0,
      auto: false,
      user: ws.user || null,
      userId: ws.user?.id || null,
      clientId: ws.meta.clientId || null,
      level: levelFromExp(ws.user?.exp ?? ws.meta.exp ?? 0),
      exp: ws.user?.exp || ws.meta.exp || 0,
      coins: Number.isFinite(ws.user?.coins)
        ? ws.user.coins
        : Number.isFinite(ws.meta.coins)
          ? ws.meta.coins
          : INITIAL_COINS,
      character: normalizeCharacter(ws.user?.character || ws.meta.character || DEFAULT_CHARACTER),
      avatar: ws.user
        ? resolveAvatar(ws.user.avatar, ws.user.username || ws.user.id)
        : normalizeAvatar(ws.meta.avatar || DEFAULT_AVATAR)
    };
    this.players.push(p);
    ws.meta.roomId = this.id;
    return p;
  }

  addBot(name) {
    if (this.players.length >= 3) return null;
    const prof = botProfileFor(name);
    // 先选电脑头像（尽量不与桌上重复），再按头像性别选同性别配音角色，避免女角色配男声/男角色配女声
    const usedAvatars = new Set(this.players.map((p) => normalizeAvatar(p.avatar || DEFAULT_AVATAR)));
    const avatarPool = AVATARS.filter((a) => !usedAvatars.has(a.id));
    const avatarPoolUse = avatarPool.length ? avatarPool : AVATARS;
    const avatarObj = avatarPoolUse[Math.floor(Math.random() * avatarPoolUse.length)] || AVATARS[0];
    const avatar = avatarObj.id;
    const usedCharacters = new Set(this.players.map((p) => normalizeCharacter(p.character)));
    const character = pickCharacterForGender(avatarById(avatar).gender, usedCharacters);
    const p = {
      id: 'bot-' + Math.random().toString(36).slice(2, 9),
      name,
      seat: this.freeSeat(),
      ws: null,
      isBot: true,
      connected: true,
      hand: [],
      score: 0,
      bid: null,
      ready: true,
      playCount: 0,
      lastVoiceAt: 0,
      auto: false,
      level: prof.level,
      exp: prof.exp,
      coins: prof.coins,
      character,
      avatar
    };
    this.players.push(p);
    return p;
  }

  setCharacter(playerId, character) {
    const p = this.players.find((x) => x.id === playerId);
    if (!p || p.isBot) return;
    p.character = normalizeCharacter(character);
    this.sendAll();
  }

  setAvatar(playerId, avatar) {
    const p = this.players.find((x) => x.id === playerId);
    if (!p || p.isBot) return;
    p.avatar = normalizeAvatar(avatar);
    this.sendAll();
  }

  clearBotTimers() {
    clearTimeout(this.nudgeTimer);
    this.nudgeTimer = null;
    for (const t of this.botVoiceTimers) clearTimeout(t);
    this.botVoiceTimers = [];
  }

  // 电脑语音已关闭：机器人不再主动发声，也不对快捷语音做语音回复
  botVoice() {}

  // 人类发送快捷语音后，电脑不再语音回应
  botReplyToVoice() {}

  freeSeat() {
    const used = new Set(this.players.map((p) => p.seat));
    for (let s = 0; s < 3; s++) if (!used.has(s)) return s;
    return -1;
  }

  player(seat) {
    return this.players.find((p) => p.seat === seat);
  }

  nextSeat(seat) {
    // 逆时针：视觉上「我(下) → 右 → 左」
    return (seat + 2) % 3;
  }

  log(text) {
    this.logs.push(text);
    if (this.logs.length > 30) this.logs.shift();
  }

  start() {
    if (this.closed || this.players.length < 3) return;
    this.startRound();
  }

  startRound() {
    if (this.closed || this.players.length < 3) return;
    clearTimeout(this.turnTimer);
    clearTimeout(this.botReadyTimer);
    this.turnTimer = null;
    this.botReadyTimer = null;
    this.clearBotTimers();

    const deck = shuffle(createDeck());
    const ordered = [...this.players].sort((a, b) => a.seat - b.seat);
    ordered.forEach((p, i) => {
      p.hand = sortHand(deck.slice(i * 17, (i + 1) * 17));
      p.bid = null;
      p.ready = false;
      p.playCount = 0;
      p.lastAction = '';
    });
    this.bottom = sortHand(deck.slice(51, 54));

    this.phase = 'bid';
    this.landlord = null;
    this.baseScore = 0;
    this.multiplier = 1;
    this.lastPlay = null;
    this.passCount = 0;
    this.trick = [null, null, null];
    this.result = null;
    this.bombsBySeat = [0, 0, 0];
    this.rocketsBySeat = [0, 0, 0];
    this.highestBid = { seat: -1, value: 0 };
    const bidStart = Math.floor(Math.random() * 3);
    this.bidOrder = [
      bidStart,
      this.nextSeat(bidStart),
      this.nextSeat(this.nextSeat(bidStart))
    ];
    this.bidIndex = 0;
    this.logs = [];
    this.log('发牌完成，开始叫地主');

    this.beginTurn(this.bidOrder[0], BID_SECONDS);
    this.sendAll();
  }

  beginTurn(seat, seconds) {
    if (this.closed) return;
    clearTimeout(this.turnTimer);
    clearTimeout(this.nudgeTimer);
    this.nudgeTimer = null;
    this.turn = seat;
    this.deadline = Date.now() + seconds * 1000;
    const p = this.player(seat);
    if (!p) return;

    if (p.isBot || p.auto) {
      this.deadline = null;
      const delay = this.fastAuto
        ? 80 + Math.random() * 80
        : p.isBot
          ? 550 + Math.random() * 650
          : 850 + Math.random() * 500;
      this.scheduleAuto(seat, delay);
      return;
    }

    this.turnTimer = setTimeout(() => this.onTimeout(seat), seconds * 1000);

    // 人类思考太久时，机器人主动催一下
    if (this.players.some((x) => x.isBot)) {
      this.nudgeTimer = setTimeout(() => {
        if (this.closed || this.turn !== seat) return;
        const bot = this.players.find((x) => x.isBot);
        if (bot) this.botVoice(bot.seat, 'hurry', 0);
      }, Math.max(6000, seconds * 1000 - 12000));
    }
  }

  // 机器人 / 托管玩家共用自动出牌调度
  scheduleAuto(seat, delay) {
    clearTimeout(this.turnTimer);
    this.turnTimer = setTimeout(() => {
      if (this.closed || this.turn !== seat) return;
      if (this.phase === 'bid') this.botBid(seat);
      else if (this.phase === 'play') this.botPlay(seat);
    }, delay);
  }

  setAuto(seat, on) {
    const p = this.player(seat);
    if (!p || p.isBot) return;
    const next = !!on;
    if (p.auto === next) return;
    p.auto = next;
    this.log(`${p.name} ${next ? '开启托管' : '取消托管'}`);

    const active = this.phase === 'bid' || this.phase === 'play';
    if (active && this.turn === seat) {
      clearTimeout(this.turnTimer);
      if (next) {
        this.deadline = null;
        this.scheduleAuto(seat, 850 + Math.random() * 500);
      } else {
        // 取消托管时把剩余操作时间还给玩家
        const seconds = this.phase === 'bid' ? BID_SECONDS : PLAY_SECONDS;
        this.deadline = Date.now() + seconds * 1000;
        this.turnTimer = setTimeout(() => this.onTimeout(seat), seconds * 1000);
      }
    } else if (this.phase === 'ended' && next) {
      // 结算界面开启托管：自动准备下一局
      clearTimeout(this.turnTimer);
      this.turnTimer = setTimeout(() => {
        if (!this.closed && this.phase === 'ended' && p.auto) this.ready(seat);
      }, 700);
    }
    this.sendAll();
  }

  onTimeout(seat) {
    if (this.closed || this.turn !== seat) return;
    if (this.phase === 'bid') {
      this.bid(seat, 0);
      return;
    }
    if (this.phase === 'play') {
      if (this.lastPlay) {
        this.pass(seat);
      } else {
        const p = this.player(seat);
        const choice = suggestPlay(p ? p.hand : [], null);
        if (choice) this.play(seat, choice.cards);
        else this.pass(seat);
      }
    }
  }

  bid(seat, value, auto = false) {
    if (this.phase !== 'bid') return this.error(seat, '当前不是叫地主阶段');
    if (this.turn !== seat) return this.error(seat, '还没轮到你叫分');
    if (![0, 1, 2, 3].includes(value)) return this.error(seat, '叫分不合法');
    if (value !== 0 && value <= this.highestBid.value) {
      return this.error(seat, '叫分必须高于当前最高分');
    }

    const p = this.player(seat);
    if (!auto) p.auto = false;
    p.bid = value;
    p.lastAction = value === 0 ? '不叫' : `叫${value}分`;
    if (value > this.highestBid.value) this.highestBid = { seat, value };
    this.log(`${p.name} ${value === 0 ? '不叫' : `叫 ${value} 分`}`);

    this.bidIndex += 1;

    if (value === 3) {
      this.setLandlord(seat);
      return;
    }

    if (this.bidIndex >= 3) {
      if (this.highestBid.value === 0) {
        this.turn = null;
        this.deadline = null;
        this.log('三家都不叫，重新发牌');
        this.sendAll();
        clearTimeout(this.turnTimer);
        this.turnTimer = setTimeout(() => {
          if (!this.closed && this.phase === 'bid') this.startRound();
        }, 1500);
        return;
      }
      this.setLandlord(this.highestBid.seat);
      return;
    }

    this.beginTurn(this.bidOrder[this.bidIndex], BID_SECONDS);
    this.sendAll();
  }

  setLandlord(seat) {
    const p = this.player(seat);
    if (!p) return;
    p.hand = sortHand([...p.hand, ...this.bottom]);
    this.landlord = seat;
    this.phase = 'play';
    this.baseScore = Math.max(1, this.highestBid.value);
    this.lastPlay = null;
    this.passCount = 0;
    this.bidIndex = 3;
    this.log(`${p.name} 成为地主 · 底分 ${this.baseScore}`);
    if (p.isBot) this.botVoice(seat, 'grab', 500);
    this.beginTurn(seat, PLAY_SECONDS);
    this.sendAll();
  }

  play(seat, cardIds, auto = false) {
    if (this.phase !== 'play') return this.error(seat, '当前不能出牌');
    if (this.turn !== seat) return this.error(seat, '还没轮到你');
    if (!Array.isArray(cardIds) || cardIds.length === 0) {
      return this.error(seat, '请选择要出的牌');
    }

    const p = this.player(seat);
    if (!auto) p.auto = false;
    const ids = [...new Set(cardIds)];
    if (ids.length !== cardIds.length) return this.error(seat, '出牌数据异常');
    const handSet = new Set(p.hand);
    if (!ids.every((id) => handSet.has(id))) return this.error(seat, '你没有这些牌');

    const combo = analyze(ids);
    if (!combo) return this.error(seat, '牌型不合法');

    if (this.lastPlay && !beats(combo, this.lastPlay.combo)) {
      return this.error(seat, '管不上上家的牌');
    }

    // 新一轮开始时清空桌面，之前一轮的牌保留到下一次真正出牌
    if (!this.lastPlay) this.trick = [null, null, null];

    const idSet = new Set(ids);
    p.hand = p.hand.filter((id) => !idSet.has(id));
    p.playCount += 1;

    this.trick[seat] = { cards: combo.cards.slice(), type: combo.type };
    this.lastPlay = { seat, cards: combo.cards.slice(), combo };
    this.passCount = 0;
    p.lastAction = comboLabel(combo);
    this.log(`${p.name} 出牌 · ${comboLabel(combo)}`);

    if (isBomb(combo)) {
      this.multiplier *= 2;
      if (combo.type === 'rocket') this.rocketsBySeat[seat] = (this.rocketsBySeat[seat] || 0) + 1;
      else this.bombsBySeat[seat] = (this.bombsBySeat[seat] || 0) + 1;
      this.log(`${combo.type === 'rocket' ? '王炸' : '炸弹'}！倍数 ×2 → ${this.multiplier}`);
    }

    if (p.hand.length === 0) {
      this.finish(seat);
      return;
    }

    this.beginTurn(this.nextSeat(seat), PLAY_SECONDS);
    this.sendAll();
  }

  pass(seat, auto = false) {
    if (this.phase !== 'play') return this.error(seat, '当前不能过牌');
    if (this.turn !== seat) return this.error(seat, '还没轮到你');
    if (!this.lastPlay) return this.error(seat, '你是本轮出牌人，必须出牌');

    const p = this.player(seat);
    if (!auto) p.auto = false;
    p.lastAction = '不要';
    this.trick[seat] = { pass: true };
    this.passCount += 1;
    this.log(`${p.name} 不要`);

    this.beginTurn(this.nextSeat(seat), PLAY_SECONDS);
    if (this.passCount >= 2) {
      this.lastPlay = null;
      this.passCount = 0;
    }
    this.sendAll();
  }

  finish(winnerSeat) {
    clearTimeout(this.turnTimer);
    clearTimeout(this.nudgeTimer);
    this.turnTimer = null;
    this.nudgeTimer = null;
    this.turn = null;
    this.deadline = null;
    this.phase = 'ended';

    const landlordWon = winnerSeat === this.landlord;
    const landlord = this.player(this.landlord);
    const peasants = this.players.filter((p) => p.seat !== this.landlord);

    let spring = false;
    if (landlordWon && peasants.every((p) => p.playCount === 0)) spring = true;
    if (!landlordWon && landlord.playCount === 1) spring = true;
    if (spring) {
      this.multiplier *= 2;
      this.log(landlordWon ? '春天！倍数 ×2' : '反春天！倍数 ×2');
    }

    const unit = this.baseScore * this.multiplier;
    const deltas = [0, 0, 0];
    if (landlordWon) {
      deltas[this.landlord] = 2 * unit;
      peasants.forEach((p) => (deltas[p.seat] = -unit));
    } else {
      deltas[this.landlord] = -2 * unit;
      peasants.forEach((p) => (deltas[p.seat] = unit));
    }
    this.players.forEach((p) => (p.score += deltas[p.seat]));

    this.result = {
      winnerSeat,
      landlordSeat: this.landlord,
      landlordWon,
      spring,
      unit,
      deltas,
      baseScore: this.baseScore,
      multiplier: this.multiplier,
      bombsBySeat: this.bombsBySeat.slice(),
      rocketsBySeat: this.rocketsBySeat.slice()
    };
    this.log(landlordWon ? '地主获胜！' : '农民获胜！');
    this.settleProgress(deltas, this.result);
    const winner = this.player(winnerSeat);
    if (winner && winner.isBot) {
      this.botVoice(winnerSeat, 'thanks', 700);
    } else {
      const bot = this.players.find((x) => x.isBot);
      if (bot) this.botVoice(bot.seat, 'again', 900);
    }
    this.sendAll();

    const onlineHumans = this.players.some(
      (p) => !p.isBot && p.ws && p.ws.readyState === 1
    );
    if (this.tableNo && !onlineHumans) {
      this.fastAuto = true;
      clearTimeout(this.botReadyTimer);
      this.botReadyTimer = setTimeout(() => {
        if (!this.closed && this.phase === 'ended') this.resetToLobby(false);
      }, 900);
      this.onTableChanged?.();
      return;
    }

    const autoPlayers = this.players.filter((p) => p.isBot || p.auto);
    if (autoPlayers.length) {
      this.botReadyTimer = setTimeout(() => {
        if (this.closed || this.phase !== 'ended') return;
        autoPlayers.forEach((p) => {
          if (p.isBot || p.auto) this.ready(p.seat);
        });
      }, 1500);
    }
  }

  // 牌桌回到大厅空桌/保留仍在线的真人，等待下一轮入座
  resetToLobby(keepHumans = true) {
    clearTimeout(this.turnTimer);
    clearTimeout(this.botReadyTimer);
    clearTimeout(this.nudgeTimer);
    this.turnTimer = null;
    this.botReadyTimer = null;
    this.nudgeTimer = null;
    this.clearBotTimers();
    this.phase = 'lobby';
    this.turn = null;
    this.deadline = null;
    this.landlord = null;
    this.bottom = [];
    this.baseScore = 0;
    this.multiplier = 1;
    this.lastPlay = null;
    this.passCount = 0;
    this.trick = [null, null, null];
    this.result = null;
    this.highestBid = { seat: -1, value: 0 };
    this.bidOrder = [];
    this.bidIndex = 0;
    this.logs = [];
    this.botRequest = null;
    this.fastAuto = false;
    this.players = keepHumans
      ? this.players.filter((p) => !p.isBot && p.ws && p.ws.readyState === 1)
      : [];
    for (const p of this.players) {
      p.hand = [];
      p.bid = null;
      p.ready = false;
      p.auto = false;
      p.connected = true;
      p.score = 0;
      p.playCount = 0;
      p.lastAction = '';
      p.lastVoiceAt = 0;
      if (p.ws) p.ws.meta.roomId = this.id;
    }
    this.sendAll();
    this.onTableChanged?.();
  }

  sendTo(p, obj) {
    if (!p.ws || p.ws.readyState !== 1) return;
    try {
      p.ws.send(JSON.stringify(obj));
    } catch {}
  }

  // 结算虚拟游戏币「撒币」、经验与等级
  settleProgress(deltas, result) {
    for (const p of this.players) {
      const won =
        (result.landlordWon && p.seat === result.landlordSeat) ||
        (!result.landlordWon && p.seat !== result.landlordSeat);
      const info = {
        delta: deltas[p.seat] || 0,
        won,
        role: p.seat === result.landlordSeat ? 'landlord' : 'peasant',
        multiplier: result.multiplier,
        spring: result.spring,
        bombs: result.bombsBySeat ? result.bombsBySeat[p.seat] || 0 : 0,
        rockets: result.rocketsBySeat ? result.rocketsBySeat[p.seat] || 0 : 0
      };
      if (p.isBot) {
        // 机器人也按同样的规则结算撒币/经验/等级，水平随等级成长
        try {
          const prog = applyProgress({ coins: p.coins, exp: p.exp, level: p.level }, info);
          p.level = prog.level;
          p.exp = prog.exp;
          p.coins = prog.coins;
        } catch {}
        continue;
      }
      const ws = p.ws;
      const userObj = ws?.user || p.user;
      // 掉线且没有账号的游客无法结算，直接跳过
      if (!ws && !userObj) continue;
      try {
        if (userObj) {
          const { user, progress, newlyUnlocked } = applyGameResult(userObj, info);
          p.user = user;
          if (ws) ws.user = user;
          p.level = user.level;
          p.exp = user.exp;
          p.coins = user.coins;
          if (ws?.meta) {
            ws.meta.level = user.level;
            ws.meta.exp = user.exp;
            ws.meta.coins = user.coins;
          }
          this.sendTo(p, { t: 'profile', user: publicUser(user), progress, newlyUnlocked });
        } else {
          const progress = applyProgress(
            { coins: p.coins, exp: p.exp, level: p.level },
            info
          );
          p.level = progress.level;
          p.exp = progress.exp;
          p.coins = progress.coins;
          if (ws?.meta) {
            ws.meta.level = p.level;
            ws.meta.exp = p.exp;
            ws.meta.coins = p.coins;
          }
          this.sendTo(p, {
            t: 'profile',
            guest: true,
            user: {
              name: p.name,
              level: p.level,
              exp: p.exp,
              coins: p.coins,
              character: p.character,
              guest: true
            },
            progress
          });
        }
      } catch (err) {
        console.error('[settle] 进度结算失败:', err.message);
      }
    }
  }

  // 快捷语音：只接受白名单短语，1.5 秒内只能发一条
  voice(seat, id) {
    if (this.phase === 'waiting') return;
    const p = this.player(seat);
    const text = p && typeof id === 'string' ? characterLine(p.character, id) : null;
    if (!text || typeof text !== 'string' || !p) return;
    const now = Date.now();
    if (p.lastVoiceAt && now - p.lastVoiceAt < 1500) return;
    p.lastVoiceAt = now;
    this.log(`${p.name}：${text}`);
    this.broadcast({
      t: 'voice',
      seat,
      name: p.name,
      text,
      voiceId: id,
      character: normalizeCharacter(p.character || DEFAULT_CHARACTER)
    });
    this.botReplyToVoice(id);
  }

  broadcast(obj) {
    for (const p of this.players) {
      if (!p.ws || p.ws.readyState !== 1) continue;
      try {
        p.ws.send(JSON.stringify(obj));
      } catch {}
    }
  }

  // 语音聊天信令转发（只在同房间玩家之间）
  relayRtc(fromSeat, data) {
    if (!data || typeof data !== 'object') return;
    const to = Number(data.to);
    const target = this.players.find((p) => p.seat === to && !p.isBot);
    if (!target || !target.ws || target.ws.readyState !== 1) return;
    const out = { t: 'rtc', from: fromSeat, data: { type: data.type } };
    if (data.sdp) out.data.sdp = data.sdp;
    if (data.candidate) out.data.candidate = data.candidate;
    try {
      target.ws.send(JSON.stringify(out));
    } catch {}
  }

  relayRtcState(seat, on) {
    this.broadcast({ t: 'rtcState', seat, on: !!on });
  }

  ready(seat) {
    if (this.phase !== 'ended') return;
    const p = this.player(seat);
    if (!p || p.ready) return;
    p.ready = true;
    if (this.players.length === 3 && this.players.every((x) => x.ready)) {
      this.startRound();
    } else {
      this.sendAll();
    }
  }

  isTeammate(a, b) {
    return this.landlord != null && a !== this.landlord && b !== this.landlord;
  }

  botBid(seat) {
    const p = this.player(seat);
    if (!p || this.phase !== 'bid' || this.turn !== seat) return;
    const value = chooseBid(p.hand, this.highestBid.value, p.level || 10);
    this.bid(seat, value, true);
  }

  botPlay(seat) {
    const p = this.player(seat);
    if (!p || this.phase !== 'play' || this.turn !== seat) return;

    const counts = [0, 0, 0];
    for (const x of this.players) counts[x.seat] = x.hand.length;
    const choice = chooseBotPlay({
      hand: p.hand,
      seat,
      level: p.level || 10,
      landlordSeat: this.landlord,
      counts,
      lastPlay: this.lastPlay
        ? { seat: this.lastPlay.seat, combo: this.lastPlay.combo }
        : null
    });

    if (!choice) {
      if (this.lastPlay) {
        this.pass(seat, true);
        return;
      }
      const fallback = suggestPlay(p.hand, null);
      if (fallback) {
        this.play(seat, fallback.cards, true);
        if (isBomb(fallback.combo)) this.botVoice(seat, fallback.combo.type, 600);
      } else {
        this.pass(seat, true);
      }
      return;
    }
    this.play(seat, choice.cards, true);
    if (isBomb(choice.combo)) this.botVoice(seat, choice.combo.type, 600);
  }

  error(seat, message) {
    const p = this.player(seat);
    if (p && p.ws && p.ws.readyState === 1) {
      try {
        p.ws.send(JSON.stringify({ t: 'error', message }));
      } catch {}
    }
  }

  snapshot(seat) {
    const me = this.player(seat);
    return {
      t: 'state',
      roomId: this.id,
      tableNo: this.tableNo,
      phase: this.phase,
      you: seat,
      turn: this.turn,
      deadline: this.deadline,
      landlord: this.landlord,
      baseScore: this.baseScore,
      multiplier: this.multiplier,
      highestBid: this.highestBid,
      botRequest: this.botRequest
        ? {
            requesterSeat: this.botRequest.requesterSeat,
            approvals: this.botRequest.approvals.slice()
          }
        : null,
      players: this.players
        .slice()
        .sort((a, b) => a.seat - b.seat)
        .map((p) => ({
          seat: p.seat,
          name: p.name,
          isBot: p.isBot,
          handCount: p.hand.length,
          role: this.landlord == null ? '' : p.seat === this.landlord ? 'landlord' : 'peasant',
          bid: p.bid,
          score: p.score,
          ready: p.ready,
          connected: p.connected,
          auto: !!p.auto,
          level: p.level || 1,
          coins: Number.isFinite(p.coins) ? p.coins : 0,
          character: normalizeCharacter(p.character || DEFAULT_CHARACTER),
          avatar: p.avatar || (p.isBot ? 'bot' : DEFAULT_AVATAR),
          isUser: !!(p.ws?.user || p.user),
          lastAction: p.lastAction || ''
        })),
      bottom: this.landlord == null ? null : this.bottom.slice(),
      myHand: me ? me.hand.slice() : [],
      lastPlay: this.lastPlay
        ? { seat: this.lastPlay.seat, cards: this.lastPlay.cards.slice(), type: this.lastPlay.combo.type }
        : null,
      trick: this.trick.map((t) =>
        t ? (t.pass ? { pass: true } : { cards: t.cards.slice(), type: t.type }) : null
      ),
      lastLog: this.logs.length ? this.logs[this.logs.length - 1] : '',
      logs: this.logs.slice(-5),
      result: this.result
    };
  }

  sendAll() {
    if (this.closed) return;
    for (const p of this.players) {
      if (!p.ws || p.ws.readyState !== 1) continue;
      try {
        p.ws.send(JSON.stringify(this.snapshot(p.seat)));
      } catch {}
    }
  }

  removePlayer(id, reason = '玩家离开了房间') {
    const p = this.players.find((x) => x.id === id);
    if (!p) return;

    // 对局中掉线/退出：不销毁牌局，转为托管继续打，结算照常入账
    if (this.phase === 'bid' || this.phase === 'play') {
      const ws = p.ws;
      if (ws) {
        p.user = p.user || ws.user || null;
        if (ws.meta) ws.meta.roomId = null;
      }
      p.ws = null;
      p.connected = false;
      p.auto = true;
      p.lastAction = '掉线托管';
      this.log(`${p.name} ${reason || '掉线'}，已自动转为托管`);

      const onlineHumans = this.players.some(
        (x) => !x.isBot && x.ws && x.ws.readyState === 1
      );
      if (!onlineHumans) this.fastAuto = true;

      // 如果正好轮到该玩家，立刻转入自动操作
      if (this.turn === p.seat) {
        clearTimeout(this.turnTimer);
        clearTimeout(this.nudgeTimer);
        this.nudgeTimer = null;
        this.deadline = null;
        this.scheduleAuto(p.seat, this.fastAuto ? 80 : 650 + Math.random() * 350);
      }
      this.onTableChanged?.();
      this.sendAll();
      return;
    }

    this.players = this.players.filter((x) => x.id !== id);
    if (p.ws) p.ws.meta.roomId = null;

    if (this.tableNo) {
      this.onTableChanged?.();
      return;
    }

    if (this.humans.length === 0) {
      this.destroy(null);
      return;
    }
    this.destroy('有玩家离开，房间已解散');
  }

  destroy(reason) {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.turnTimer);
    clearTimeout(this.botReadyTimer);
    this.turnTimer = null;
    this.botReadyTimer = null;
    this.clearBotTimers();
    for (const p of this.players) {
      if (!p.ws || p.ws.readyState !== 1) continue;
      p.ws.meta.roomId = null;
      if (reason) {
        try {
          p.ws.send(JSON.stringify({ t: 'roomClosed', reason }));
        } catch {}
      }
    }
    this.players = [];
    if (this.onDestroy) this.onDestroy(this);
  }
}

export function comboLabel(combo) {
  return `${TYPE_NAMES[combo.type] || combo.type}·${combo.cards.length}张`;
}
