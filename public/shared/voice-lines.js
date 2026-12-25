// 快捷语音短语（服务端与客户端共用，服务端只接受白名单 id）
export const VOICE_LINES = [
  { id: 'hurry', text: '快点吧，我等到花儿都谢了' },
  { id: 'fight', text: '不要走，决战到天亮' },
  { id: 'praise', text: '你的牌打得也太好了' },
  { id: 'grab', text: '我抢地主' },
  { id: 'pass', text: '不要' },
  { id: 'cantbeat', text: '要不起' },
  { id: 'bomb', text: '炸弹' },
  { id: 'rocket', text: '王炸' },
  { id: 'stable', text: '这局稳了' },
  { id: 'thanks', text: '承让了' },
  { id: 'again', text: '再来一局' },
  { id: 'roast_praise', text: '我操！你这牌打的太牛逼了' },
  { id: 'roast_pass', text: '操他妈，不要，过！' },
  { id: 'roast_cantbeat', text: '我了个操，管不住' },
  { id: 'roast_bomb', text: '我尼玛，炸炸炸！' }
];

export const VOICE_MAP = Object.fromEntries(VOICE_LINES.map((v) => [v.id, v.text]));
