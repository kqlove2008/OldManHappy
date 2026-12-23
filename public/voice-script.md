# 角色录音台词清单（每角色 25 条）

> 当前 `public/audio/voices/` 下是 AI 占位配音（不是本人录音）。
> 把真人录音按下面文件名放到 `voice-raw/<角色id>/<文件名>`，然后运行：

```bash
node tools/import-voices.mjs
```

支持 mp3 / m4a / wav / ogg / aac / flac；有 ffmpeg 时会自动转成单声道 44.1k MP3 并统一响度。
每条录音建议 1-3 秒，语速自然，文件名必须与下表完全一致（扩展名可变）。

## 东北男声（dongbei_male）

目录：`voice-raw/dongbei_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：哎呀妈呀，这牌打得真讲究 |
| `hurry.mp3` | 快捷语音·催快点：麻溜儿的，别搁那儿磨叽了 |
| `fight.mp3` | 快捷语音·别走继续：别走啊，咱再整两把 |
| `praise.mp3` | 快捷语音·夸对手：哎呀妈呀，这牌打得贼带劲 |
| `grab.mp3` | 快捷语音·抢地主：这地主，我来当，没毛病 |
| `pass.mp3` | 快捷语音/不要：不要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，真整不了 |
| `bomb.mp3` | 炸弹：炸了嗷！ |
| `rocket.mp3` | 王炸：王炸！这下没招了吧 |
| `stable.mp3` | 快捷语音·稳了：这把稳了，妥妥的 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，客气啥 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把，整就完了 |
| `start.mp3` | 其他玩家成为地主时：地主已产生，开始出牌 |
| `type_single.mp3` | 出牌播报：单张 |
| `type_pair.mp3` | 出牌播报：对子 |
| `type_trio.mp3` | 出牌播报：三张 |
| `type_trio_single.mp3` | 出牌播报：三带一 |
| `type_trio_pair.mp3` | 出牌播报：三带二 |
| `type_straight.mp3` | 出牌播报：顺子 |
| `type_straight_pair.mp3` | 出牌播报：连对 |
| `type_plane.mp3` | 出牌播报：飞机 |
| `type_plane_single.mp3` | 出牌播报：飞机带单 |
| `type_plane_pair.mp3` | 出牌播报：飞机带对 |
| `type_four_two_single.mp3` | 出牌播报：四带二 |
| `type_four_two_pair.mp3` | 出牌播报：四带两对 |

## 东北女声（dongbei_female）

目录：`voice-raw/dongbei_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：麻溜儿的，别磨叽了 |
| `hurry.mp3` | 快捷语音·催快点：快点儿吧，别磨磨蹭蹭的 |
| `fight.mp3` | 快捷语音·别走继续：走啥走，再玩会儿呗 |
| `praise.mp3` | 快捷语音·夸对手：哎哟，这牌打得老漂亮了 |
| `grab.mp3` | 快捷语音·抢地主：这地主，我来当，妥妥的 |
| `pass.mp3` | 快捷语音/不要：不要，过吧 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，真没招儿 |
| `bomb.mp3` | 炸弹：炸弹！吓一跳吧 |
| `rocket.mp3` | 王炸：王炸！服不服吧 |
| `stable.mp3` | 快捷语音·稳了：这局稳当的，放心吧 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让啦，谢谢啊 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一局，接着乐呵 |
| `start.mp3` | 其他玩家成为地主时：地主已产生，开始出牌 |
| `type_single.mp3` | 出牌播报：单张 |
| `type_pair.mp3` | 出牌播报：对子 |
| `type_trio.mp3` | 出牌播报：三张 |
| `type_trio_single.mp3` | 出牌播报：三带一 |
| `type_trio_pair.mp3` | 出牌播报：三带二 |
| `type_straight.mp3` | 出牌播报：顺子 |
| `type_straight_pair.mp3` | 出牌播报：连对 |
| `type_plane.mp3` | 出牌播报：飞机 |
| `type_plane_single.mp3` | 出牌播报：飞机带单 |
| `type_plane_pair.mp3` | 出牌播报：飞机带对 |
| `type_four_two_single.mp3` | 出牌播报：四带二 |
| `type_four_two_pair.mp3` | 出牌播报：四带两对 |

## 天津男声（tianjin_male）

目录：`voice-raw/tianjin_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：好嘛，介牌打得真讲究 |
| `hurry.mp3` | 快捷语音·催快点：赶紧的嘿，介都多会儿了 |
| `fight.mp3` | 快捷语音·别走继续：别走啊，再逗会儿闷子 |
| `praise.mp3` | 快捷语音·夸对手：嚯，介牌打得，倍儿讲究 |
| `grab.mp3` | 快捷语音·抢地主：介地主我来，您了瞧好 |
| `pass.mp3` | 快捷语音/不要：不要，过介儿 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，介真没法儿 |
| `bomb.mp3` | 炸弹：炸弹！嚯，热闹了 |
| `rocket.mp3` | 王炸：王炸！介回没跑儿了吧 |
| `stable.mp3` | 快捷语音·稳了：介把稳了，您了放心 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，您了客气 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把，乐呵乐呵 |
| `start.mp3` | 其他玩家成为地主时：地主已产生，开始出牌 |
| `type_single.mp3` | 出牌播报：单张 |
| `type_pair.mp3` | 出牌播报：对子 |
| `type_trio.mp3` | 出牌播报：三张 |
| `type_trio_single.mp3` | 出牌播报：三带一 |
| `type_trio_pair.mp3` | 出牌播报：三带二 |
| `type_straight.mp3` | 出牌播报：顺子 |
| `type_straight_pair.mp3` | 出牌播报：连对 |
| `type_plane.mp3` | 出牌播报：飞机 |
| `type_plane_single.mp3` | 出牌播报：飞机带单 |
| `type_plane_pair.mp3` | 出牌播报：飞机带对 |
| `type_four_two_single.mp3` | 出牌播报：四带二 |
| `type_four_two_pair.mp3` | 出牌播报：四带两对 |

## 天津女声（tianjin_female）

目录：`voice-raw/tianjin_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：姐姐我出牌，您了瞧好 |
| `hurry.mp3` | 快捷语音·催快点：快着点儿嘿，等得我花儿都谢了 |
| `fight.mp3` | 快捷语音·别走继续：别走别走，再玩会儿嘛 |
| `praise.mp3` | 快捷语音·夸对手：哎呀，介牌打得可真哏儿 |
| `grab.mp3` | 快捷语音·抢地主：地主我来，介把听我的 |
| `pass.mp3` | 快捷语音/不要：不要，过啦 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起呀，介可咋整 |
| `bomb.mp3` | 炸弹：炸弹！介下热闹喽 |
| `rocket.mp3` | 王炸：王炸！看你还咋接 |
| `stable.mp3` | 快捷语音·稳了：介局稳稳的，放心吧 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，谢谢您嘞 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把呗，多哏儿啊 |
| `start.mp3` | 其他玩家成为地主时：地主已产生，开始出牌 |
| `type_single.mp3` | 出牌播报：单张 |
| `type_pair.mp3` | 出牌播报：对子 |
| `type_trio.mp3` | 出牌播报：三张 |
| `type_trio_single.mp3` | 出牌播报：三带一 |
| `type_trio_pair.mp3` | 出牌播报：三带二 |
| `type_straight.mp3` | 出牌播报：顺子 |
| `type_straight_pair.mp3` | 出牌播报：连对 |
| `type_plane.mp3` | 出牌播报：飞机 |
| `type_plane_single.mp3` | 出牌播报：飞机带单 |
| `type_plane_pair.mp3` | 出牌播报：飞机带对 |
| `type_four_two_single.mp3` | 出牌播报：四带二 |
| `type_four_two_pair.mp3` | 出牌播报：四带两对 |

## 山东男声（shandong_male）

目录：`voice-raw/shandong_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：中，这牌打得真讲究 |
| `hurry.mp3` | 快捷语音·催快点：快着点吧，咋还磨叽呢 |
| `fight.mp3` | 快捷语音·别走继续：别走啊，咱再拉两把 |
| `praise.mp3` | 快捷语音·夸对手：中！这牌打得真不孬 |
| `grab.mp3` | 快捷语音·抢地主：这地主，俺来当 |
| `pass.mp3` | 快捷语音/不要：不要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，真没法子 |
| `bomb.mp3` | 炸弹：炸弹！咋样 |
| `rocket.mp3` | 王炸：王炸！这回服了吧 |
| `stable.mp3` | 快捷语音·稳了：这局稳了，木问题 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，好说好说 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一局，杠赛来 |
| `start.mp3` | 其他玩家成为地主时：地主已产生，开始出牌 |
| `type_single.mp3` | 出牌播报：单张 |
| `type_pair.mp3` | 出牌播报：对子 |
| `type_trio.mp3` | 出牌播报：三张 |
| `type_trio_single.mp3` | 出牌播报：三带一 |
| `type_trio_pair.mp3` | 出牌播报：三带二 |
| `type_straight.mp3` | 出牌播报：顺子 |
| `type_straight_pair.mp3` | 出牌播报：连对 |
| `type_plane.mp3` | 出牌播报：飞机 |
| `type_plane_single.mp3` | 出牌播报：飞机带单 |
| `type_plane_pair.mp3` | 出牌播报：飞机带对 |
| `type_four_two_single.mp3` | 出牌播报：四带二 |
| `type_four_two_pair.mp3` | 出牌播报：四带两对 |

## 山东女声（shandong_female）

目录：`voice-raw/shandong_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：哎呀，这牌打得真不孬 |
| `hurry.mp3` | 快捷语音·催快点：快点儿吧，俺都等急了 |
| `fight.mp3` | 快捷语音·别走继续：别走呀，再耍会儿 |
| `praise.mp3` | 快捷语音·夸对手：哎哟，这牌打得忒好了 |
| `grab.mp3` | 快捷语音·抢地主：这地主，俺当了 |
| `pass.mp3` | 快捷语音/不要：不要，过吧 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，真没辙 |
| `bomb.mp3` | 炸弹：炸弹！俺炸了 |
| `rocket.mp3` | 王炸：王炸！看恁咋接 |
| `stable.mp3` | 快捷语音·稳了：这局稳了，甭担心 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让啦，甭客气 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把，多耍会儿 |
| `start.mp3` | 其他玩家成为地主时：地主已产生，开始出牌 |
| `type_single.mp3` | 出牌播报：单张 |
| `type_pair.mp3` | 出牌播报：对子 |
| `type_trio.mp3` | 出牌播报：三张 |
| `type_trio_single.mp3` | 出牌播报：三带一 |
| `type_trio_pair.mp3` | 出牌播报：三带二 |
| `type_straight.mp3` | 出牌播报：顺子 |
| `type_straight_pair.mp3` | 出牌播报：连对 |
| `type_plane.mp3` | 出牌播报：飞机 |
| `type_plane_single.mp3` | 出牌播报：飞机带单 |
| `type_plane_pair.mp3` | 出牌播报：飞机带对 |
| `type_four_two_single.mp3` | 出牌播报：四带二 |
| `type_four_two_pair.mp3` | 出牌播报：四带两对 |

## 邯郸男声（handan_male）

目录：`voice-raw/handan_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：嗯，这牌打得真得劲儿 |
| `hurry.mp3` | 快捷语音·催快点：快点儿吧，咋这么慢哩 |
| `fight.mp3` | 快捷语音·别走继续：别走嘞，再打两把 |
| `praise.mp3` | 快捷语音·夸对手：哟，这牌打得可真地道 |
| `grab.mp3` | 快捷语音·抢地主：这地主，归我咧 |
| `pass.mp3` | 快捷语音/不要：不要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，没法儿 |
| `bomb.mp3` | 炸弹：炸弹！炸咧 |
| `rocket.mp3` | 王炸：王炸！没跑儿咧 |
| `stable.mp3` | 快捷语音·稳了：这局稳咧，放心吧 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，别客气 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一局，接着玩儿 |
| `start.mp3` | 其他玩家成为地主时：地主已产生，开始出牌 |
| `type_single.mp3` | 出牌播报：单张 |
| `type_pair.mp3` | 出牌播报：对子 |
| `type_trio.mp3` | 出牌播报：三张 |
| `type_trio_single.mp3` | 出牌播报：三带一 |
| `type_trio_pair.mp3` | 出牌播报：三带二 |
| `type_straight.mp3` | 出牌播报：顺子 |
| `type_straight_pair.mp3` | 出牌播报：连对 |
| `type_plane.mp3` | 出牌播报：飞机 |
| `type_plane_single.mp3` | 出牌播报：飞机带单 |
| `type_plane_pair.mp3` | 出牌播报：飞机带对 |
| `type_four_two_single.mp3` | 出牌播报：四带二 |
| `type_four_two_pair.mp3` | 出牌播报：四带两对 |

## 邯郸女声（handan_female）

目录：`voice-raw/handan_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：中，这牌打得真不错 |
| `hurry.mp3` | 快捷语音·催快点：快着点儿吧，等得慌 |
| `fight.mp3` | 快捷语音·别走继续：别走呀，再玩一会儿呗 |
| `praise.mp3` | 快捷语音·夸对手：哎呀，这牌打得真好 |
| `grab.mp3` | 快捷语音·抢地主：地主我来咧，瞧好 |
| `pass.mp3` | 快捷语音/不要：不要，过啦 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，真没法儿 |
| `bomb.mp3` | 炸弹：炸弹！吓着了吧 |
| `rocket.mp3` | 王炸：王炸！这回没招了吧 |
| `stable.mp3` | 快捷语音·稳了：这局稳当咧 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让啦，谢谢 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把呗，热闹 |
| `start.mp3` | 其他玩家成为地主时：地主已产生，开始出牌 |
| `type_single.mp3` | 出牌播报：单张 |
| `type_pair.mp3` | 出牌播报：对子 |
| `type_trio.mp3` | 出牌播报：三张 |
| `type_trio_single.mp3` | 出牌播报：三带一 |
| `type_trio_pair.mp3` | 出牌播报：三带二 |
| `type_straight.mp3` | 出牌播报：顺子 |
| `type_straight_pair.mp3` | 出牌播报：连对 |
| `type_plane.mp3` | 出牌播报：飞机 |
| `type_plane_single.mp3` | 出牌播报：飞机带单 |
| `type_plane_pair.mp3` | 出牌播报：飞机带对 |
| `type_four_two_single.mp3` | 出牌播报：四带二 |
| `type_four_two_pair.mp3` | 出牌播报：四带两对 |

## 唐山男声（tangshan_male）

目录：`voice-raw/tangshan_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：哎呀，这牌打得忒讲究 |
| `hurry.mp3` | 快捷语音·催快点：快点儿吧，忒磨叽了 |
| `fight.mp3` | 快捷语音·别走继续：别走啊，再玩儿会儿 |
| `praise.mp3` | 快捷语音·夸对手：嚯，这牌打得忒好 |
| `grab.mp3` | 快捷语音·抢地主：这地主，我当了 |
| `pass.mp3` | 快捷语音/不要：不要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，忒费劲 |
| `bomb.mp3` | 炸弹：炸弹！响不响 |
| `rocket.mp3` | 王炸：王炸！没治了吧 |
| `stable.mp3` | 快捷语音·稳了：这局稳了，没跑儿 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，好说 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把，忒过瘾 |
| `start.mp3` | 其他玩家成为地主时：地主已产生，开始出牌 |
| `type_single.mp3` | 出牌播报：单张 |
| `type_pair.mp3` | 出牌播报：对子 |
| `type_trio.mp3` | 出牌播报：三张 |
| `type_trio_single.mp3` | 出牌播报：三带一 |
| `type_trio_pair.mp3` | 出牌播报：三带二 |
| `type_straight.mp3` | 出牌播报：顺子 |
| `type_straight_pair.mp3` | 出牌播报：连对 |
| `type_plane.mp3` | 出牌播报：飞机 |
| `type_plane_single.mp3` | 出牌播报：飞机带单 |
| `type_plane_pair.mp3` | 出牌播报：飞机带对 |
| `type_four_two_single.mp3` | 出牌播报：四带二 |
| `type_four_two_pair.mp3` | 出牌播报：四带两对 |

## 唐山女声（tangshan_female）

目录：`voice-raw/tangshan_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：快点儿吧，等着看牌呢 |
| `hurry.mp3` | 快捷语音·催快点：快着点儿呀，忒慢了 |
| `fight.mp3` | 快捷语音·别走继续：别走嘛，再玩会儿 |
| `praise.mp3` | 快捷语音·夸对手：哎哟，这牌打得忒漂亮 |
| `grab.mp3` | 快捷语音·抢地主：地主我来，瞧好吧 |
| `pass.mp3` | 快捷语音/不要：不要，过啦 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起呀，忒难了 |
| `bomb.mp3` | 炸弹：炸弹！吓你一跳 |
| `rocket.mp3` | 王炸：王炸！服了吧 |
| `stable.mp3` | 快捷语音·稳了：这局稳稳的，甭怕 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让啦，客气啥 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一局，多好玩儿 |
| `start.mp3` | 其他玩家成为地主时：地主已产生，开始出牌 |
| `type_single.mp3` | 出牌播报：单张 |
| `type_pair.mp3` | 出牌播报：对子 |
| `type_trio.mp3` | 出牌播报：三张 |
| `type_trio_single.mp3` | 出牌播报：三带一 |
| `type_trio_pair.mp3` | 出牌播报：三带二 |
| `type_straight.mp3` | 出牌播报：顺子 |
| `type_straight_pair.mp3` | 出牌播报：连对 |
| `type_plane.mp3` | 出牌播报：飞机 |
| `type_plane_single.mp3` | 出牌播报：飞机带单 |
| `type_plane_pair.mp3` | 出牌播报：飞机带对 |
| `type_four_two_single.mp3` | 出牌播报：四带二 |
| `type_four_two_pair.mp3` | 出牌播报：四带两对 |
