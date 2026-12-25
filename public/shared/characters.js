// 角色配置与台词（按地方口音划分，不使用真实人物姓名）。
// 当前 public/audio/voices 下为 AI 占位配音（非真人录音，口音为占位风格）；
// 把真人录音按 25 个文件名放进 voice-raw/<角色id>/ 后运行 tools/import-voices.mjs 即可替换。
import { VOICE_MAP } from './voice-lines.js';

export const CHARACTERS = [
  {
    id: 'dongbei_male',
    gender: 'm',
    name: '东北男声',
    emoji: '🧣',
    desc: '东北口音 · 豪爽男声',
    pitch: 0.86,
    rate: 0.98,
    sample: '哎呀妈呀，这牌打得真讲究'
  },
  {
    id: 'dongbei_female',
    gender: 'f',
    name: '东北女声',
    emoji: '🌻',
    desc: '东北口音 · 爽朗女声',
    pitch: 1.16,
    rate: 1.04,
    sample: '麻溜儿的，别磨叽了'
  },
  {
    id: 'tianjin_male',
    gender: 'm',
    name: '天津男声',
    emoji: '🎭',
    desc: '天津口音 · 幽默男声',
    pitch: 0.94,
    rate: 1.06,
    sample: '好嘛，介牌打得真讲究'
  },
  {
    id: 'tianjin_female',
    gender: 'f',
    name: '天津女声',
    emoji: '🍬',
    desc: '天津口音 · 干脆女声',
    pitch: 1.1,
    rate: 1.06,
    sample: '姐姐我出牌，您了瞧好'
  },
  {
    id: 'shandong_male',
    gender: 'm',
    name: '山东男声',
    emoji: '⛰️',
    desc: '山东口音 · 厚道男声',
    pitch: 0.82,
    rate: 0.96,
    sample: '中，这牌打得真讲究'
  },
  {
    id: 'shandong_female',
    gender: 'f',
    name: '山东女声',
    emoji: '🌾',
    desc: '山东口音 · 朴实女声',
    pitch: 1.08,
    rate: 0.98,
    sample: '哎呀，这牌打得真不孬'
  },
  {
    id: 'handan_male',
    gender: 'm',
    name: '邯郸男声',
    emoji: '🏛️',
    desc: '邯郸口音 · 沉稳男声',
    pitch: 0.9,
    rate: 0.94,
    sample: '嗯，这牌打得真得劲儿'
  },
  {
    id: 'handan_female',
    gender: 'f',
    name: '邯郸女声',
    emoji: '🌺',
    desc: '邯郸口音 · 温和女声',
    pitch: 1.04,
    rate: 0.96,
    sample: '中，这牌打得真不错'
  },
  {
    id: 'tangshan_male',
    gender: 'm',
    name: '唐山男声',
    emoji: '🍢',
    desc: '唐山口音 · 实在男声',
    pitch: 0.88,
    rate: 0.92,
    sample: '哎呀，这牌打得忒讲究'
  },
  {
    id: 'tangshan_female',
    gender: 'f',
    name: '唐山女声',
    emoji: '🌹',
    desc: '唐山口音 · 热情女声',
    pitch: 1.12,
    rate: 1.02,
    sample: '快点儿吧，等着看牌呢'
  },
  {
    id: 'beijing_male',
    gender: 'm',
    name: '北京男声',
    emoji: '🏮',
    desc: '北京口音 · 京味儿男声',
    pitch: 0.92,
    rate: 1.0,
    sample: '得嘞，您瞧好儿吧，这牌打得地道'
  },
  {
    id: 'beijing_female',
    gender: 'f',
    name: '北京女声',
    emoji: '🎐',
    desc: '北京口音 · 爽利女声',
    pitch: 1.1,
    rate: 1.02,
    sample: '哎哟喂，您这牌打得可真讲究'
  },
  {
    id: 'shaanxi_male',
    gender: 'm',
    name: '陕西男声',
    emoji: '🍜',
    desc: '陕西口音 · 耿直男声',
    pitch: 0.84,
    rate: 0.96,
    sample: '额滴神呀，这牌打得嫽扎咧'
  },
  {
    id: 'shaanxi_female',
    gender: 'f',
    name: '陕西女声',
    emoji: '🍎',
    desc: '陕西口音 · 爽直女声',
    pitch: 1.1,
    rate: 1.0,
    sample: '来咧来咧，这牌打得嫽得很'
  },
  {
    id: 'sichuan_male',
    gender: 'm',
    name: '四川男声',
    emoji: '🌶️',
    desc: '四川口音 · 耿直男声',
    pitch: 0.96,
    rate: 1.04,
    sample: '莫慌嘛，这牌打得巴适得板'
  },
  {
    id: 'sichuan_female',
    gender: 'f',
    name: '四川女声',
    emoji: '🍲',
    desc: '四川口音 · 火辣女声',
    pitch: 1.14,
    rate: 1.04,
    sample: '要得嘛，这牌打得真巴适'
  },
  {
    id: 'yue_male',
    gender: 'm',
    name: '粤语男声',
    emoji: '🐉',
    desc: '粤语口音 · 豪气男声',
    pitch: 0.9,
    rate: 1.02,
    sample: '唔使急，呢铺牌打得几靓'
  },
  {
    id: 'yue_female',
    gender: 'f',
    name: '粤语女声',
    emoji: '🍵',
    desc: '粤语口音 · 爽朗女声',
    pitch: 1.08,
    rate: 1.02,
    sample: '唔好意思，呢铺牌我食硬'
  },
  {
    id: 'taiwan_male',
    gender: 'm',
    name: '台湾男声',
    emoji: '🍹',
    desc: '台湾腔 · 温和男声',
    pitch: 0.96,
    rate: 1.0,
    sample: '好啦好啦，这手牌打得不错喔'
  },
  {
    id: 'taiwan_female',
    gender: 'f',
    name: '台湾女声',
    emoji: '🌸',
    desc: '台湾腔 · 甜美女生',
    pitch: 1.16,
    rate: 1.02,
    sample: '唉哟，这手牌打得也太好了吧'
  },
  {
    id: 'hunan_male',
    gender: 'm',
    name: '湖南男声',
    emoji: '🌶️',
    desc: '湖南口音 · 爽利男声',
    pitch: 0.9,
    rate: 1.02,
    sample: '要得咯，这牌打得蛮傲'
  },
  {
    id: 'hunan_female',
    gender: 'f',
    name: '湖南女声',
    emoji: '🌺',
    desc: '湖南口音 · 火辣女声',
    pitch: 1.1,
    rate: 1.04,
    sample: '韵味咧，这牌打得蛮灵泛'
  },
  {
    id: 'jiangxi_male',
    gender: 'm',
    name: '江西男声',
    emoji: '🍊',
    desc: '江西口音 · 耿直男声',
    pitch: 0.9,
    rate: 0.98,
    sample: '恰噶，这牌打得蛮好'
  },
  {
    id: 'jiangxi_female',
    gender: 'f',
    name: '江西女声',
    emoji: '🍑',
    desc: '江西口音 · 甜辣女声',
    pitch: 1.1,
    rate: 1.02,
    sample: '蛮俏皮咧，这牌打得真好'
  },
  {
    id: 'shanxi_male',
    gender: 'm',
    name: '山西男声',
    emoji: '🍜',
    desc: '山西口音 · 厚道男声',
    pitch: 0.86,
    rate: 0.96,
    sample: '不赖哇，这牌打得真得劲'
  },
  {
    id: 'shanxi_female',
    gender: 'f',
    name: '山西女声',
    emoji: '🌾',
    desc: '山西口音 · 爽快女声',
    pitch: 1.08,
    rate: 1,
    sample: '真俊咧，这牌打得真好'
  },
  {
    id: 'huizhou_male',
    gender: 'm',
    name: '徽州男声',
    emoji: '🏞️',
    desc: '徽州口音 · 淳朴男声',
    pitch: 0.88,
    rate: 0.96,
    sample: '好架势，这牌打得真排场'
  },
  {
    id: 'huizhou_female',
    gender: 'f',
    name: '徽州女声',
    emoji: '🌸',
    desc: '徽州口音 · 温婉女声',
    pitch: 1.1,
    rate: 1,
    sample: '真排场噢，这牌打得好'
  },
  {
    id: 'shanghai_male',
    gender: 'm',
    name: '上海男声',
    emoji: '🌆',
    desc: '上海口音 · 老克勒男声',
    pitch: 0.92,
    rate: 0.98,
    sample: '老灵额，迭只牌打得真好'
  },
  {
    id: 'shanghai_female',
    gender: 'f',
    name: '上海女声',
    emoji: '💐',
    desc: '上海口音 · 嗲糯女声',
    pitch: 1.12,
    rate: 1,
    sample: '灵光额，迭只牌打得老好额'
  },
  {
    id: 'baoding_male',
    gender: 'm',
    name: '保定男声',
    emoji: '🌽',
    desc: '保定口音 · 实在男声',
    pitch: 0.88,
    rate: 0.98,
    sample: '得劲儿，这牌打得真不赖呗'
  },
  {
    id: 'baoding_female',
    gender: 'f',
    name: '保定女声',
    emoji: '🌻',
    desc: '保定口音 · 爽朗女声',
    pitch: 1.08,
    rate: 1,
    sample: '真地道呗，这牌打得好'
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
  },
  beijing_male: {
    hurry: '劳驾您快着点儿，我这都等半天了',
    fight: '别介呀，再陪我玩儿两把',
    praise: '得嘞，您这牌打得可真地道',
    grab: '这地主归我了，您擎好儿吧',
    pass: '不要，过',
    cantbeat: '要不起，真没辙了',
    bomb: '炸弹！给您来个响儿的',
    rocket: '王炸！这回没跑儿了吧',
    stable: '这局稳了，您就放宽心吧',
    thanks: '承让承让，您客气了',
    again: '再来一把，咱接着玩儿'
  },
  beijing_female: {
    hurry: '哎哟喂，您倒是快点儿呀',
    fight: '别走呀，再玩会儿嘛',
    praise: '哟，您这牌打得真漂亮',
    grab: '这地主我来当，您瞧好儿吧',
    pass: '不要，过',
    cantbeat: '要不起，真没办法',
    bomb: '炸弹！吓您一跳吧',
    rocket: '王炸！看您还怎么接',
    stable: '这局稳了，您放心吧',
    thanks: '承让啦，谢谢您嘞',
    again: '再来一局吧，多有意思呀'
  },
  shaanxi_male: {
    hurry: '快些儿嘛，额都等急咧',
    fight: '甭走嘛，再耍两把',
    praise: '嫽扎咧，这牌打得好得很',
    grab: '这地主，额来当',
    pass: '不要，过',
    cantbeat: '要不起，额没招咧',
    bomb: '炸弹！炸咧',
    rocket: '王炸！看你还咋接',
    stable: '这局稳咧，放一百个心',
    thanks: '承让承让，客气啥哩',
    again: '再来一把，耍美咧'
  },
  shaanxi_female: {
    hurry: '快点儿嘛，等得额都心急咧',
    fight: '甭走甭走，再耍会儿',
    praise: '哎呀，这牌打得真嫽',
    grab: '这地主，额来当咧',
    pass: '不要，过',
    cantbeat: '要不起呀，没法儿咧',
    bomb: '炸弹！嘹咋咧',
    rocket: '王炸！看你还咋办',
    stable: '这局稳当得很',
    thanks: '承让咧，甭客气',
    again: '再来一把，热闹得很'
  },
  sichuan_male: {
    hurry: '搞快点嘛，等到花儿都谢了',
    fight: '莫走嘛，再整两把噻',
    praise: '巴适得板，这牌打得好凶',
    grab: '这个地主，我来当噻',
    pass: '不要，过噻',
    cantbeat: '要不起，莫得办法',
    bomb: '炸弹！炸起',
    rocket: '王炸！看你还爪子',
    stable: '这把稳得很，莫慌',
    thanks: '承让承让，莫客气',
    again: '再来一把，巴适'
  },
  sichuan_female: {
    hurry: '快点儿噻，等得好着急哦',
    fight: '莫走哦，再耍一会儿嘛',
    praise: '安逸，这牌打得真好',
    grab: '地主我来当，要得',
    pass: '不要，过咯',
    cantbeat: '要不起，没得法咯',
    bomb: '炸弹！安得儿逸',
    rocket: '王炸！看你咋个办',
    stable: '这局稳当得板',
    thanks: '承让咯，谢啦',
    again: '再来一局嘛，好耍'
  },
  yue_male: {
    hurry: '快啲啦，等到颈都长埋',
    fight: '唔好走住，再打多两铺',
    praise: '好嘢，呢铺牌打得真靓',
    grab: '呢个地主，我嚟做',
    pass: '唔要，过',
    cantbeat: '要唔起，真系冇符',
    bomb: '炸弹！炸到你懵',
    rocket: '王炸！睇你点接',
    stable: '呢铺稳阵，放心啦',
    thanks: '承让晒，多谢',
    again: '再嚟一铺，好过瘾'
  },
  yue_female: {
    hurry: '快啲手啦，等得我好心急呀',
    fight: '唔好走呀，再玩一阵先啦',
    praise: '哇，呢铺牌打得超靓',
    grab: '地主我嚟做，睇住啦',
    pass: '唔要，过',
    cantbeat: '要唔起呀，冇办法',
    bomb: '炸弹！吓亲你未',
    rocket: '王炸！睇你仲接唔接到',
    stable: '呢局好稳阵，唔使惊',
    thanks: '承让啦，唔该晒',
    again: '再嚟一局啦，好开心'
  },
  taiwan_male: {
    hurry: '快点啦，人家等到都快睡着了',
    fight: '不要走啦，再玩一下下嘛',
    praise: '哇，这手牌打得超厉害的啦',
    grab: '这个地主我来当，可以吗',
    pass: '不要，过',
    cantbeat: '要不起啦，真的没办法',
    bomb: '炸弹！吓到了吧',
    rocket: '王炸！看你怎么办啦',
    stable: '这局稳了啦，安啦',
    thanks: '承让承让，谢谢你喔',
    again: '再来一局啦，超好玩的'
  },
  taiwan_female: {
    hurry: '快一点啦，等你等到花儿都谢了耶',
    fight: '不要走啦，再陪人家玩一下嘛',
    praise: '哇塞，这手牌打得也太好了吧',
    grab: '地主换我来当，好不好嘛',
    pass: '不要，过喔',
    cantbeat: '要不起啦，人家真的没办法',
    bomb: '炸弹！有没有吓到你',
    rocket: '王炸！看你还有什么招',
    stable: '这局稳稳的啦，放心',
    thanks: '承让承让，谢谢你的啦',
    again: '再来一局嘛，很好玩耶'
  },
  hunan_male: {
    hurry: '快些子咯，我等到花儿都谢哒',
    fight: '莫走咯，再搞两盘噻',
    praise: '要得咯，你这牌打得蛮傲',
    grab: '咯把地主我来做咯',
    pass: '不要，过咯',
    cantbeat: '要不起咧，冇得办法',
    bomb: '炸弹咧！怕啵',
    rocket: '王炸！看你何什接',
    stable: '咯局稳板哒，放心咯',
    thanks: '承让咯，多谢哒',
    again: '再来一盘咯，韵味'
  },
  hunan_female: {
    hurry: '快点子咯，莫磨磨蹭蹭哒',
    fight: '莫走嘛，再玩一盘啰',
    praise: '哟，你这牌打得蛮灵泛咧',
    grab: '咯个地主我来当，要得啵',
    pass: '不要，过啰',
    cantbeat: '要不起咧，真的冇得法',
    bomb: '炸弹咧！吓哒啵',
    rocket: '王炸！看你哦改接',
    stable: '咯盘稳当得很，莫急',
    thanks: '承让承让，客气啥啰',
    again: '再来一把啰，几多韵味'
  },
  jiangxi_male: {
    hurry: '快些子咯，我等到花儿都谢啰',
    fight: '莫走得咯，再打两把啰',
    praise: '恰噶！你个牌打得蛮好',
    grab: '咯个地主我来当啰',
    pass: '不要，过啰',
    cantbeat: '要不起哦，冇得法子',
    bomb: '炸弹咯！吓到冇',
    rocket: '王炸！看你还接得啵',
    stable: '咯把稳得狠，莫慌',
    thanks: '承让啰，多谢咯',
    again: '再来一把咯，几多好耍'
  },
  jiangxi_female: {
    hurry: '快些子啰，等得我好着急咯',
    fight: '莫走嘛，再耍一下啰',
    praise: '哇，你个牌打得蛮俏皮咧',
    grab: '地主我来当，要得不啰',
    pass: '不要，过啰',
    cantbeat: '要不起哦，真冇办法',
    bomb: '炸弹咯！吓倒你冇',
    rocket: '王炸！看你还咋个接',
    stable: '咯局稳当咯，放心啰',
    thanks: '承让承让，多谢啰',
    again: '再来一把啰，蛮好耍'
  },
  shanxi_male: {
    hurry: '快些儿哇，额都等急咧',
    fight: '甭走咧，再耍两把哇',
    praise: '不赖哇，你这牌打得真得劲',
    grab: '这地主，额来当咧哇',
    pass: '不要，过哇',
    cantbeat: '要不起咧，真没招',
    bomb: '炸弹！炸咧哇',
    rocket: '王炸！看你还咋接',
    stable: '这局稳当咧，甭急',
    thanks: '承让咧，歇歇哇',
    again: '再来一把哇，闹他个痛快'
  },
  shanxi_female: {
    hurry: '快点儿哇，等得额心焦咧',
    fight: '甭走哇，再耍一会儿',
    praise: '哎呀，你这牌打得真俊咧',
    grab: '这地主额来当，行哇',
    pass: '不要，过咧',
    cantbeat: '要不起呀，木办法',
    bomb: '炸弹！吓煞人咧',
    rocket: '王炸！看你咋个办',
    stable: '这局稳咧，甭怕',
    thanks: '承让咧，客气个啥',
    again: '再来一把哇，多红火'
  },
  huizhou_male: {
    hurry: '快些子噢，我等得花都谢了噢',
    fight: '莫走噢，再打两把噢',
    praise: '好咯好咯，你这牌打得真架势',
    grab: '这个地主我来做噢',
    pass: '不要，过噢',
    cantbeat: '要不起噢，真没得法',
    bomb: '炸弹噢！吓你一跳吧',
    rocket: '王炸噢！看你还怎么接',
    stable: '这局稳得很噢，放心',
    thanks: '承让承让，多谢噢',
    again: '再来一把噢，热闹'
  },
  huizhou_female: {
    hurry: '快点儿噢，等得我急死噢',
    fight: '莫走嘛，再玩一会儿噢',
    praise: '哟，你这牌打得真排场噢',
    grab: '地主我来当噢，瞧好',
    pass: '不要，过噢',
    cantbeat: '要不起噢，真没法子',
    bomb: '炸弹噢！吓着你了吧',
    rocket: '王炸噢！看你怎么办',
    stable: '这局稳当当噢',
    thanks: '承让噢，谢谢噢',
    again: '再来一局噢，真有趣'
  },
  shanghai_male: {
    hurry: '侬快点好伐，我等到花儿也谢脱了',
    fight: '覅走呀，再白相两盘伐',
    praise: '侬只牌打得老灵额',
    grab: '地主我来做伐',
    pass: '覅要，过伐',
    cantbeat: '要勿起，真嘸没办法',
    bomb: '炸弹！吓侬一跳伐',
    rocket: '王炸！看侬哪能接',
    stable: '迭盘稳了，放心伐',
    thanks: '承让承让，谢谢侬伐',
    again: '再来一盘伐，闹猛'
  },
  shanghai_female: {
    hurry: '侬快眼好伐，我等得急煞了',
    fight: '覅走呀，再白相歇歇伐',
    praise: '哟，侬迭只牌打得老灵光额',
    grab: '地主我来当，侬看好伐',
    pass: '覅要，过伐',
    cantbeat: '要勿起呀，真嘸办法',
    bomb: '炸弹！吓侬一跳伐',
    rocket: '王炸！看侬哪能办',
    stable: '迭盘稳当当，覅急',
    thanks: '承让承让，谢谢侬',
    again: '再来一盘伐，老闹猛额'
  },
  baoding_male: {
    hurry: '快着点儿呗，我这都等半天了',
    fight: '别走呗，再玩儿两把',
    praise: '得劲儿！你这牌打得真不赖',
    grab: '这地主我来当，你就擎好儿呗',
    pass: '不要，过呗',
    cantbeat: '要不起呗，真没辙',
    bomb: '炸弹！给你来个响的呗',
    rocket: '王炸！这回没跑儿了吧',
    stable: '这局稳了，你就放心吧呗',
    thanks: '承让承让，客气啥呗',
    again: '再来一把呗，多热闹'
  },
  baoding_female: {
    hurry: '快点儿呗，等得我都着急了',
    fight: '别走呗，再玩会儿呗',
    praise: '哟，你这牌打得真地道呗',
    grab: '这地主我来当，瞧好儿呗',
    pass: '不要，过呗',
    cantbeat: '要不起呗，真没法儿',
    bomb: '炸弹！吓你一跳呗',
    rocket: '王炸！看你还怎么接呗',
    stable: '这局稳稳的，甭担心呗',
    thanks: '承让啦，谢谢呗',
    again: '再来一局呗，多有意思'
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

// 角色语音性别：'m' 男声 / 'f' 女声（与头像 gender 对齐）
export function characterGender(id) {
  const c = characterById(id);
  if (c && (c.gender === 'f' || c.gender === 'm')) return c.gender;
  return String(c?.id || id || '').endsWith('_female') ? 'f' : 'm';
}

export function charactersByGender(gender) {
  const g = gender === 'f' || gender === 'female' ? 'f' : 'm';
  return CHARACTERS.filter((c) => characterGender(c.id) === g);
}

// 给电脑/默认角色按头像性别挑一个同性别、未占用的配音角色
export function pickCharacterForGender(gender, used = [], rand = Math.random) {
  const g = gender === 'f' || gender === 'female' ? 'f' : 'm';
  const usedSet = new Set();
  for (const id of used || []) usedSet.add(normalizeCharacter(id));
  const pool = CHARACTERS.filter((c) => characterGender(c.id) === g && !usedSet.has(c.id));
  const list = pool.length ? pool : CHARACTERS.filter((c) => characterGender(c.id) === g);
  if (!list.length) return DEFAULT_CHARACTER;
  const r = typeof rand === 'function' ? rand() : Math.random();
  const idx = Math.min(list.length - 1, Math.max(0, Math.floor(r * list.length)));
  return list[idx].id;
}

export function characterLine(character, id) {
  if (!id || !Object.prototype.hasOwnProperty.call(VOICE_MAP, id)) return null;
  const c = normalizeCharacter(character);
  return CHARACTER_LINES[c]?.[id] || VOICE_MAP[id];
}

// 录音清单：每个角色需要 29 个文件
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
  'roast_praise',
  'roast_pass',
  'roast_cantbeat',
  'roast_bomb',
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
