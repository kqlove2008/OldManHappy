// 角色配置与台词（按地方口音划分，不使用真实人物姓名）。
// 当前 public/audio/voices 下为 AI 占位配音（非真人录音，口音为占位风格）；
// 把真人录音按 25 个文件名放进 voice-raw/<角色id>/ 后运行 tools/import-voices.mjs 即可替换。
import { VOICE_MAP } from './voice-lines.js';

export const CHARACTERS = [
  {
    id: 'dongbei_male',
    name: '东北男声',
    emoji: '🧣',
    desc: '东北口音 · 豪爽男声',
    pitch: 0.86,
    rate: 0.98,
    sample: '哎呀妈呀，这牌打得真讲究'
  },
  {
    id: 'dongbei_female',
    name: '东北女声',
    emoji: '🌻',
    desc: '东北口音 · 爽朗女声',
    pitch: 1.16,
    rate: 1.04,
    sample: '麻溜儿的，别磨叽了'
  },
  {
    id: 'tianjin_male',
    name: '天津男声',
    emoji: '🎭',
    desc: '天津口音 · 幽默男声',
    pitch: 0.94,
    rate: 1.06,
    sample: '好嘛，介牌打得真讲究'
  },
  {
    id: 'tianjin_female',
    name: '天津女声',
    emoji: '🍬',
    desc: '天津口音 · 干脆女声',
    pitch: 1.1,
    rate: 1.06,
    sample: '姐姐我出牌，您了瞧好'
  },
  {
    id: 'shandong_male',
    name: '山东男声',
    emoji: '⛰️',
    desc: '山东口音 · 厚道男声',
    pitch: 0.82,
    rate: 0.96,
    sample: '中，这牌打得真讲究'
  },
  {
    id: 'shandong_female',
    name: '山东女声',
    emoji: '🌾',
    desc: '山东口音 · 朴实女声',
    pitch: 1.08,
    rate: 0.98,
    sample: '哎呀，这牌打得真不孬'
  },
  {
    id: 'handan_male',
    name: '邯郸男声',
    emoji: '🏛️',
    desc: '邯郸口音 · 沉稳男声',
    pitch: 0.9,
    rate: 0.94,
    sample: '嗯，这牌打得真得劲儿'
  },
  {
    id: 'handan_female',
    name: '邯郸女声',
    emoji: '🌺',
    desc: '邯郸口音 · 温和女声',
    pitch: 1.04,
    rate: 0.96,
    sample: '中，这牌打得真不错'
  },
  {
    id: 'tangshan_male',
    name: '唐山男声',
    emoji: '🪨',
    desc: '唐山口音 · 实在男声',
    pitch: 0.88,
    rate: 0.92,
    sample: '哎呀，这牌打得忒讲究'
  },
  {
    id: 'tangshan_female',
    name: '唐山女声',
    emoji: '🌹',
    desc: '唐山口音 · 热情女声',
    pitch: 1.12,
    rate: 1.02,
    sample: '快点儿吧，等着看牌呢'
  }
];

export const DEFAULT_CHARACTER = CHARACTERS[0].id;

// 兼容旧版本存档 / 旧链接里的角色 id（旧人物名全部迁移到地方口音角色）
const LEGACY_IDS = {
  guodegang: 'dongbei_male',
  zhaobenshan: 'dongbei_male',
  songdandan: 'dongbei_female',
  shenteng: 'tianjin_male',
  jialing: 'shandong_female',
  chenpeisi: 'handan_male',
  zhaolirong: 'tangshan_female'
};

const CHARACTER_LINES = {
  dongbei_male: {
    hurry: '麻溜儿的，别搁那儿磨叽了',
    fight: '别走啊，咱再整两把',
    praise: '哎呀妈呀，这牌打得贼带劲',
    grab: '这地主，我来当，没毛病',
    pass: '不要，过',
    cantbeat: '要不起，真整不了',
    bomb: '炸了嗷！',
    rocket: '王炸！这下没招了吧',
    stable: '这把稳了，妥妥的',
    thanks: '承让承让，客气啥',
    again: '再来一把，整就完了'
  },
  dongbei_female: {
    hurry: '快点儿吧，别磨磨蹭蹭的',
    fight: '走啥走，再玩会儿呗',
    praise: '哎哟，这牌打得老漂亮了',
    grab: '这地主，我来当，妥妥的',
    pass: '不要，过吧',
    cantbeat: '要不起，真没招儿',
    bomb: '炸弹！吓一跳吧',
    rocket: '王炸！服不服吧',
    stable: '这局稳当的，放心吧',
    thanks: '承让啦，谢谢啊',
    again: '再来一局，接着乐呵'
  },
  tianjin_male: {
    hurry: '赶紧的嘿，介都多会儿了',
    fight: '别走啊，再逗会儿闷子',
    praise: '嚯，介牌打得，倍儿讲究',
    grab: '介地主我来，您了瞧好',
    pass: '不要，过介儿',
    cantbeat: '要不起，介真没法儿',
    bomb: '炸弹！嚯，热闹了',
    rocket: '王炸！介回没跑儿了吧',
    stable: '介把稳了，您了放心',
    thanks: '承让承让，您了客气',
    again: '再来一把，乐呵乐呵'
  },
  tianjin_female: {
    hurry: '快着点儿嘿，等得我花儿都谢了',
    fight: '别走别走，再玩会儿嘛',
    praise: '哎呀，介牌打得可真哏儿',
    grab: '地主我来，介把听我的',
    pass: '不要，过啦',
    cantbeat: '要不起呀，介可咋整',
    bomb: '炸弹！介下热闹喽',
    rocket: '王炸！看你还咋接',
    stable: '介局稳稳的，放心吧',
    thanks: '承让承让，谢谢您嘞',
    again: '再来一把呗，多哏儿啊'
  },
  shandong_male: {
    hurry: '快着点吧，咋还磨叽呢',
    fight: '别走啊，咱再拉两把',
    praise: '中！这牌打得真不孬',
    grab: '这地主，俺来当',
    pass: '不要，过',
    cantbeat: '要不起，真没法子',
    bomb: '炸弹！咋样',
    rocket: '王炸！这回服了吧',
    stable: '这局稳了，木问题',
    thanks: '承让承让，好说好说',
    again: '再来一局，杠赛来'
  },
  shandong_female: {
    hurry: '快点儿吧，俺都等急了',
    fight: '别走呀，再耍会儿',
    praise: '哎哟，这牌打得忒好了',
    grab: '这地主，俺当了',
    pass: '不要，过吧',
    cantbeat: '要不起，真没辙',
    bomb: '炸弹！俺炸了',
    rocket: '王炸！看恁咋接',
    stable: '这局稳了，甭担心',
    thanks: '承让啦，甭客气',
    again: '再来一把，多耍会儿'
  },
  handan_male: {
    hurry: '快点儿吧，咋这么慢哩',
    fight: '别走嘞，再打两把',
    praise: '哟，这牌打得可真地道',
    grab: '这地主，归我咧',
    pass: '不要，过',
    cantbeat: '要不起，没法儿',
    bomb: '炸弹！炸咧',
    rocket: '王炸！没跑儿咧',
    stable: '这局稳咧，放心吧',
    thanks: '承让承让，别客气',
    again: '再来一局，接着玩儿'
  },
  handan_female: {
    hurry: '快着点儿吧，等得慌',
    fight: '别走呀，再玩一会儿呗',
    praise: '哎呀，这牌打得真好',
    grab: '地主我来咧，瞧好',
    pass: '不要，过啦',
    cantbeat: '要不起，真没法儿',
    bomb: '炸弹！吓着了吧',
    rocket: '王炸！这回没招了吧',
    stable: '这局稳当咧',
    thanks: '承让啦，谢谢',
    again: '再来一把呗，热闹'
  },
  tangshan_male: {
    hurry: '快点儿吧，忒磨叽了',
    fight: '别走啊，再玩儿会儿',
    praise: '嚯，这牌打得忒好',
    grab: '这地主，我当了',
    pass: '不要，过',
    cantbeat: '要不起，忒费劲',
    bomb: '炸弹！响不响',
    rocket: '王炸！没治了吧',
    stable: '这局稳了，没跑儿',
    thanks: '承让承让，好说',
    again: '再来一把，忒过瘾'
  },
  tangshan_female: {
    hurry: '快着点儿呀，忒慢了',
    fight: '别走嘛，再玩会儿',
    praise: '哎哟，这牌打得忒漂亮',
    grab: '地主我来，瞧好吧',
    pass: '不要，过啦',
    cantbeat: '要不起呀，忒难了',
    bomb: '炸弹！吓你一跳',
    rocket: '王炸！服了吧',
    stable: '这局稳稳的，甭怕',
    thanks: '承让啦，客气啥',
    again: '再来一局，多好玩儿'
  }
};

export function normalizeCharacter(id) {
  const mapped = LEGACY_IDS[id] || id;
  return CHARACTERS.some((c) => c.id === mapped) ? mapped : DEFAULT_CHARACTER;
}

export function characterById(id) {
  const mapped = normalizeCharacter(id);
  return CHARACTERS.find((c) => c.id === mapped) || CHARACTERS[0];
}

export function isCharacter(id) {
  return CHARACTERS.some((c) => c.id === id);
}

export function characterLine(character, id) {
  if (!id || !Object.prototype.hasOwnProperty.call(VOICE_MAP, id)) return null;
  const c = normalizeCharacter(character);
  return CHARACTER_LINES[c]?.[id] || VOICE_MAP[id];
}

// 录音清单：每个角色需要 25 个文件
export const RECORDING_LINE_IDS = [
  'sample',
  'hurry',
  'fight',
  'praise',
  'grab',
  'pass',
  'cantbeat',
  'bomb',
  'rocket',
  'stable',
  'thanks',
  'again',
  'start',
  'type_single',
  'type_pair',
  'type_trio',
  'type_trio_single',
  'type_trio_pair',
  'type_straight',
  'type_straight_pair',
  'type_plane',
  'type_plane_single',
  'type_plane_pair',
  'type_four_two_single',
  'type_four_two_pair'
];

export const FIXED_LINES = {
  start: '地主已产生，开始出牌',
  type_single: '单张',
  type_pair: '对子',
  type_trio: '三张',
  type_trio_single: '三带一',
  type_trio_pair: '三带二',
  type_straight: '顺子',
  type_straight_pair: '连对',
  type_plane: '飞机',
  type_plane_single: '飞机带单',
  type_plane_pair: '飞机带对',
  type_four_two_single: '四带二',
  type_four_two_pair: '四带两对'
};

export function recordingScript() {
  return CHARACTERS.map((c) => ({
    id: c.id,
    name: c.name,
    files: RECORDING_LINE_IDS.map((lineId) => ({
      id: lineId,
      file: `${lineId}.mp3`,
      text: FIXED_LINES[lineId] || characterLine(c.id, lineId) || c.sample
    }))
  }));
}
