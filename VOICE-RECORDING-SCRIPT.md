# 角色录音台词清单（每角色 29 条）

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
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 北京男声（beijing_male）

目录：`voice-raw/beijing_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：得嘞，您瞧好儿吧，这牌打得地道 |
| `hurry.mp3` | 快捷语音·催快点：劳驾您快着点儿，我这都等半天了 |
| `fight.mp3` | 快捷语音·别走继续：别介呀，再陪我玩儿两把 |
| `praise.mp3` | 快捷语音·夸对手：得嘞，您这牌打得可真地道 |
| `grab.mp3` | 快捷语音·抢地主：这地主归我了，您擎好儿吧 |
| `pass.mp3` | 快捷语音/不要：不要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，真没辙了 |
| `bomb.mp3` | 炸弹：炸弹！给您来个响儿的 |
| `rocket.mp3` | 王炸：王炸！这回没跑儿了吧 |
| `stable.mp3` | 快捷语音·稳了：这局稳了，您就放宽心吧 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，您客气了 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把，咱接着玩儿 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 北京女声（beijing_female）

目录：`voice-raw/beijing_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：哎哟喂，您这牌打得可真讲究 |
| `hurry.mp3` | 快捷语音·催快点：哎哟喂，您倒是快点儿呀 |
| `fight.mp3` | 快捷语音·别走继续：别走呀，再玩会儿嘛 |
| `praise.mp3` | 快捷语音·夸对手：哟，您这牌打得真漂亮 |
| `grab.mp3` | 快捷语音·抢地主：这地主我来当，您瞧好儿吧 |
| `pass.mp3` | 快捷语音/不要：不要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，真没办法 |
| `bomb.mp3` | 炸弹：炸弹！吓您一跳吧 |
| `rocket.mp3` | 王炸：王炸！看您还怎么接 |
| `stable.mp3` | 快捷语音·稳了：这局稳了，您放心吧 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让啦，谢谢您嘞 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一局吧，多有意思呀 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 陕西男声（shaanxi_male）

目录：`voice-raw/shaanxi_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：额滴神呀，这牌打得嫽扎咧 |
| `hurry.mp3` | 快捷语音·催快点：快些儿嘛，额都等急咧 |
| `fight.mp3` | 快捷语音·别走继续：甭走嘛，再耍两把 |
| `praise.mp3` | 快捷语音·夸对手：嫽扎咧，这牌打得好得很 |
| `grab.mp3` | 快捷语音·抢地主：这地主，额来当 |
| `pass.mp3` | 快捷语音/不要：不要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，额没招咧 |
| `bomb.mp3` | 炸弹：炸弹！炸咧 |
| `rocket.mp3` | 王炸：王炸！看你还咋接 |
| `stable.mp3` | 快捷语音·稳了：这局稳咧，放一百个心 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，客气啥哩 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把，耍美咧 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 陕西女声（shaanxi_female）

目录：`voice-raw/shaanxi_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：来咧来咧，这牌打得嫽得很 |
| `hurry.mp3` | 快捷语音·催快点：快点儿嘛，等得额都心急咧 |
| `fight.mp3` | 快捷语音·别走继续：甭走甭走，再耍会儿 |
| `praise.mp3` | 快捷语音·夸对手：哎呀，这牌打得真嫽 |
| `grab.mp3` | 快捷语音·抢地主：这地主，额来当咧 |
| `pass.mp3` | 快捷语音/不要：不要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起呀，没法儿咧 |
| `bomb.mp3` | 炸弹：炸弹！嘹咋咧 |
| `rocket.mp3` | 王炸：王炸！看你还咋办 |
| `stable.mp3` | 快捷语音·稳了：这局稳当得很 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让咧，甭客气 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把，热闹得很 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 四川男声（sichuan_male）

目录：`voice-raw/sichuan_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：莫慌嘛，这牌打得巴适得板 |
| `hurry.mp3` | 快捷语音·催快点：搞快点嘛，等到花儿都谢了 |
| `fight.mp3` | 快捷语音·别走继续：莫走嘛，再整两把噻 |
| `praise.mp3` | 快捷语音·夸对手：巴适得板，这牌打得好凶 |
| `grab.mp3` | 快捷语音·抢地主：这个地主，我来当噻 |
| `pass.mp3` | 快捷语音/不要：不要，过噻 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，莫得办法 |
| `bomb.mp3` | 炸弹：炸弹！炸起 |
| `rocket.mp3` | 王炸：王炸！看你还爪子 |
| `stable.mp3` | 快捷语音·稳了：这把稳得很，莫慌 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，莫客气 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把，巴适 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 四川女声（sichuan_female）

目录：`voice-raw/sichuan_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：要得嘛，这牌打得真巴适 |
| `hurry.mp3` | 快捷语音·催快点：快点儿噻，等得好着急哦 |
| `fight.mp3` | 快捷语音·别走继续：莫走哦，再耍一会儿嘛 |
| `praise.mp3` | 快捷语音·夸对手：安逸，这牌打得真好 |
| `grab.mp3` | 快捷语音·抢地主：地主我来当，要得 |
| `pass.mp3` | 快捷语音/不要：不要，过咯 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起，没得法咯 |
| `bomb.mp3` | 炸弹：炸弹！安得儿逸 |
| `rocket.mp3` | 王炸：王炸！看你咋个办 |
| `stable.mp3` | 快捷语音·稳了：这局稳当得板 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让咯，谢啦 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一局嘛，好耍 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 粤语男声（yue_male）

目录：`voice-raw/yue_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：唔使急，呢铺牌打得几靓 |
| `hurry.mp3` | 快捷语音·催快点：快啲啦，等到颈都长埋 |
| `fight.mp3` | 快捷语音·别走继续：唔好走住，再打多两铺 |
| `praise.mp3` | 快捷语音·夸对手：好嘢，呢铺牌打得真靓 |
| `grab.mp3` | 快捷语音·抢地主：呢个地主，我嚟做 |
| `pass.mp3` | 快捷语音/不要：唔要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要唔起，真系冇符 |
| `bomb.mp3` | 炸弹：炸弹！炸到你懵 |
| `rocket.mp3` | 王炸：王炸！睇你点接 |
| `stable.mp3` | 快捷语音·稳了：呢铺稳阵，放心啦 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让晒，多谢 |
| `again.mp3` | 快捷语音·再来一局/失败：再嚟一铺，好过瘾 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 粤语女声（yue_female）

目录：`voice-raw/yue_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：唔好意思，呢铺牌我食硬 |
| `hurry.mp3` | 快捷语音·催快点：快啲手啦，等得我好心急呀 |
| `fight.mp3` | 快捷语音·别走继续：唔好走呀，再玩一阵先啦 |
| `praise.mp3` | 快捷语音·夸对手：哇，呢铺牌打得超靓 |
| `grab.mp3` | 快捷语音·抢地主：地主我嚟做，睇住啦 |
| `pass.mp3` | 快捷语音/不要：唔要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要唔起呀，冇办法 |
| `bomb.mp3` | 炸弹：炸弹！吓亲你未 |
| `rocket.mp3` | 王炸：王炸！睇你仲接唔接到 |
| `stable.mp3` | 快捷语音·稳了：呢局好稳阵，唔使惊 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让啦，唔该晒 |
| `again.mp3` | 快捷语音·再来一局/失败：再嚟一局啦，好开心 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 台湾男声（taiwan_male）

目录：`voice-raw/taiwan_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：好啦好啦，这手牌打得不错喔 |
| `hurry.mp3` | 快捷语音·催快点：快点啦，人家等到都快睡着了 |
| `fight.mp3` | 快捷语音·别走继续：不要走啦，再玩一下下嘛 |
| `praise.mp3` | 快捷语音·夸对手：哇，这手牌打得超厉害的啦 |
| `grab.mp3` | 快捷语音·抢地主：这个地主我来当，可以吗 |
| `pass.mp3` | 快捷语音/不要：不要，过 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起啦，真的没办法 |
| `bomb.mp3` | 炸弹：炸弹！吓到了吧 |
| `rocket.mp3` | 王炸：王炸！看你怎么办啦 |
| `stable.mp3` | 快捷语音·稳了：这局稳了啦，安啦 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，谢谢你喔 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一局啦，超好玩的 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 台湾女声（taiwan_female）

目录：`voice-raw/taiwan_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：唉哟，这手牌打得也太好了吧 |
| `hurry.mp3` | 快捷语音·催快点：快一点啦，等你等到花儿都谢了耶 |
| `fight.mp3` | 快捷语音·别走继续：不要走啦，再陪人家玩一下嘛 |
| `praise.mp3` | 快捷语音·夸对手：哇塞，这手牌打得也太好了吧 |
| `grab.mp3` | 快捷语音·抢地主：地主换我来当，好不好嘛 |
| `pass.mp3` | 快捷语音/不要：不要，过喔 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起啦，人家真的没办法 |
| `bomb.mp3` | 炸弹：炸弹！有没有吓到你 |
| `rocket.mp3` | 王炸：王炸！看你还有什么招 |
| `stable.mp3` | 快捷语音·稳了：这局稳稳的啦，放心 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，谢谢你的啦 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一局嘛，很好玩耶 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 湖南男声（hunan_male）

目录：`voice-raw/hunan_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：要得咯，这牌打得蛮傲 |
| `hurry.mp3` | 快捷语音·催快点：快些子咯，我等到花儿都谢哒 |
| `fight.mp3` | 快捷语音·别走继续：莫走咯，再搞两盘噻 |
| `praise.mp3` | 快捷语音·夸对手：要得咯，你这牌打得蛮傲 |
| `grab.mp3` | 快捷语音·抢地主：咯把地主我来做咯 |
| `pass.mp3` | 快捷语音/不要：不要，过咯 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起咧，冇得办法 |
| `bomb.mp3` | 炸弹：炸弹咧！怕啵 |
| `rocket.mp3` | 王炸：王炸！看你何什接 |
| `stable.mp3` | 快捷语音·稳了：咯局稳板哒，放心咯 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让咯，多谢哒 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一盘咯，韵味 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 湖南女声（hunan_female）

目录：`voice-raw/hunan_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：韵味咧，这牌打得蛮灵泛 |
| `hurry.mp3` | 快捷语音·催快点：快点子咯，莫磨磨蹭蹭哒 |
| `fight.mp3` | 快捷语音·别走继续：莫走嘛，再玩一盘啰 |
| `praise.mp3` | 快捷语音·夸对手：哟，你这牌打得蛮灵泛咧 |
| `grab.mp3` | 快捷语音·抢地主：咯个地主我来当，要得啵 |
| `pass.mp3` | 快捷语音/不要：不要，过啰 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起咧，真的冇得法 |
| `bomb.mp3` | 炸弹：炸弹咧！吓哒啵 |
| `rocket.mp3` | 王炸：王炸！看你哦改接 |
| `stable.mp3` | 快捷语音·稳了：咯盘稳当得很，莫急 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，客气啥啰 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把啰，几多韵味 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 江西男声（jiangxi_male）

目录：`voice-raw/jiangxi_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：恰噶，这牌打得蛮好 |
| `hurry.mp3` | 快捷语音·催快点：快些子咯，我等到花儿都谢啰 |
| `fight.mp3` | 快捷语音·别走继续：莫走得咯，再打两把啰 |
| `praise.mp3` | 快捷语音·夸对手：恰噶！你个牌打得蛮好 |
| `grab.mp3` | 快捷语音·抢地主：咯个地主我来当啰 |
| `pass.mp3` | 快捷语音/不要：不要，过啰 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起哦，冇得法子 |
| `bomb.mp3` | 炸弹：炸弹咯！吓到冇 |
| `rocket.mp3` | 王炸：王炸！看你还接得啵 |
| `stable.mp3` | 快捷语音·稳了：咯把稳得狠，莫慌 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让啰，多谢咯 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把咯，几多好耍 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 江西女声（jiangxi_female）

目录：`voice-raw/jiangxi_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：蛮俏皮咧，这牌打得真好 |
| `hurry.mp3` | 快捷语音·催快点：快些子啰，等得我好着急咯 |
| `fight.mp3` | 快捷语音·别走继续：莫走嘛，再耍一下啰 |
| `praise.mp3` | 快捷语音·夸对手：哇，你个牌打得蛮俏皮咧 |
| `grab.mp3` | 快捷语音·抢地主：地主我来当，要得不啰 |
| `pass.mp3` | 快捷语音/不要：不要，过啰 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起哦，真冇办法 |
| `bomb.mp3` | 炸弹：炸弹咯！吓倒你冇 |
| `rocket.mp3` | 王炸：王炸！看你还咋个接 |
| `stable.mp3` | 快捷语音·稳了：咯局稳当咯，放心啰 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，多谢啰 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把啰，蛮好耍 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 山西男声（shanxi_male）

目录：`voice-raw/shanxi_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：不赖哇，这牌打得真得劲 |
| `hurry.mp3` | 快捷语音·催快点：快些儿哇，额都等急咧 |
| `fight.mp3` | 快捷语音·别走继续：甭走咧，再耍两把哇 |
| `praise.mp3` | 快捷语音·夸对手：不赖哇，你这牌打得真得劲 |
| `grab.mp3` | 快捷语音·抢地主：这地主，额来当咧哇 |
| `pass.mp3` | 快捷语音/不要：不要，过哇 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起咧，真没招 |
| `bomb.mp3` | 炸弹：炸弹！炸咧哇 |
| `rocket.mp3` | 王炸：王炸！看你还咋接 |
| `stable.mp3` | 快捷语音·稳了：这局稳当咧，甭急 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让咧，歇歇哇 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把哇，闹他个痛快 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 山西女声（shanxi_female）

目录：`voice-raw/shanxi_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：真俊咧，这牌打得真好 |
| `hurry.mp3` | 快捷语音·催快点：快点儿哇，等得额心焦咧 |
| `fight.mp3` | 快捷语音·别走继续：甭走哇，再耍一会儿 |
| `praise.mp3` | 快捷语音·夸对手：哎呀，你这牌打得真俊咧 |
| `grab.mp3` | 快捷语音·抢地主：这地主额来当，行哇 |
| `pass.mp3` | 快捷语音/不要：不要，过咧 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起呀，木办法 |
| `bomb.mp3` | 炸弹：炸弹！吓煞人咧 |
| `rocket.mp3` | 王炸：王炸！看你咋个办 |
| `stable.mp3` | 快捷语音·稳了：这局稳咧，甭怕 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让咧，客气个啥 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把哇，多红火 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 徽州男声（huizhou_male）

目录：`voice-raw/huizhou_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：好架势，这牌打得真排场 |
| `hurry.mp3` | 快捷语音·催快点：快些子噢，我等得花都谢了噢 |
| `fight.mp3` | 快捷语音·别走继续：莫走噢，再打两把噢 |
| `praise.mp3` | 快捷语音·夸对手：好咯好咯，你这牌打得真架势 |
| `grab.mp3` | 快捷语音·抢地主：这个地主我来做噢 |
| `pass.mp3` | 快捷语音/不要：不要，过噢 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起噢，真没得法 |
| `bomb.mp3` | 炸弹：炸弹噢！吓你一跳吧 |
| `rocket.mp3` | 王炸：王炸噢！看你还怎么接 |
| `stable.mp3` | 快捷语音·稳了：这局稳得很噢，放心 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，多谢噢 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把噢，热闹 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 徽州女声（huizhou_female）

目录：`voice-raw/huizhou_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：真排场噢，这牌打得好 |
| `hurry.mp3` | 快捷语音·催快点：快点儿噢，等得我急死噢 |
| `fight.mp3` | 快捷语音·别走继续：莫走嘛，再玩一会儿噢 |
| `praise.mp3` | 快捷语音·夸对手：哟，你这牌打得真排场噢 |
| `grab.mp3` | 快捷语音·抢地主：地主我来当噢，瞧好 |
| `pass.mp3` | 快捷语音/不要：不要，过噢 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起噢，真没法子 |
| `bomb.mp3` | 炸弹：炸弹噢！吓着你了吧 |
| `rocket.mp3` | 王炸：王炸噢！看你怎么办 |
| `stable.mp3` | 快捷语音·稳了：这局稳当当噢 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让噢，谢谢噢 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一局噢，真有趣 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 上海男声（shanghai_male）

目录：`voice-raw/shanghai_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：老灵额，迭只牌打得真好 |
| `hurry.mp3` | 快捷语音·催快点：侬快点好伐，我等到花儿也谢脱了 |
| `fight.mp3` | 快捷语音·别走继续：覅走呀，再白相两盘伐 |
| `praise.mp3` | 快捷语音·夸对手：侬只牌打得老灵额 |
| `grab.mp3` | 快捷语音·抢地主：地主我来做伐 |
| `pass.mp3` | 快捷语音/不要：覅要，过伐 |
| `cantbeat.mp3` | 快捷语音/要不起：要勿起，真嘸没办法 |
| `bomb.mp3` | 炸弹：炸弹！吓侬一跳伐 |
| `rocket.mp3` | 王炸：王炸！看侬哪能接 |
| `stable.mp3` | 快捷语音·稳了：迭盘稳了，放心伐 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，谢谢侬伐 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一盘伐，闹猛 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 上海女声（shanghai_female）

目录：`voice-raw/shanghai_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：灵光额，迭只牌打得老好额 |
| `hurry.mp3` | 快捷语音·催快点：侬快眼好伐，我等得急煞了 |
| `fight.mp3` | 快捷语音·别走继续：覅走呀，再白相歇歇伐 |
| `praise.mp3` | 快捷语音·夸对手：哟，侬迭只牌打得老灵光额 |
| `grab.mp3` | 快捷语音·抢地主：地主我来当，侬看好伐 |
| `pass.mp3` | 快捷语音/不要：覅要，过伐 |
| `cantbeat.mp3` | 快捷语音/要不起：要勿起呀，真嘸办法 |
| `bomb.mp3` | 炸弹：炸弹！吓侬一跳伐 |
| `rocket.mp3` | 王炸：王炸！看侬哪能办 |
| `stable.mp3` | 快捷语音·稳了：迭盘稳当当，覅急 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，谢谢侬 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一盘伐，老闹猛额 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 保定男声（baoding_male）

目录：`voice-raw/baoding_male/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：得劲儿，这牌打得真不赖呗 |
| `hurry.mp3` | 快捷语音·催快点：快着点儿呗，我这都等半天了 |
| `fight.mp3` | 快捷语音·别走继续：别走呗，再玩儿两把 |
| `praise.mp3` | 快捷语音·夸对手：得劲儿！你这牌打得真不赖 |
| `grab.mp3` | 快捷语音·抢地主：这地主我来当，你就擎好儿呗 |
| `pass.mp3` | 快捷语音/不要：不要，过呗 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起呗，真没辙 |
| `bomb.mp3` | 炸弹：炸弹！给你来个响的呗 |
| `rocket.mp3` | 王炸：王炸！这回没跑儿了吧 |
| `stable.mp3` | 快捷语音·稳了：这局稳了，你就放心吧呗 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让承让，客气啥呗 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一把呗，多热闹 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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

## 保定女声（baoding_female）

目录：`voice-raw/baoding_female/`

| 文件名 | 使用场景/台词 |
| --- | --- |
| `sample.mp3` | 角色试听（选择角色时播放）：真地道呗，这牌打得好 |
| `hurry.mp3` | 快捷语音·催快点：快点儿呗，等得我都着急了 |
| `fight.mp3` | 快捷语音·别走继续：别走呗，再玩会儿呗 |
| `praise.mp3` | 快捷语音·夸对手：哟，你这牌打得真地道呗 |
| `grab.mp3` | 快捷语音·抢地主：这地主我来当，瞧好儿呗 |
| `pass.mp3` | 快捷语音/不要：不要，过呗 |
| `cantbeat.mp3` | 快捷语音/要不起：要不起呗，真没法儿 |
| `bomb.mp3` | 炸弹：炸弹！吓你一跳呗 |
| `rocket.mp3` | 王炸：王炸！看你还怎么接呗 |
| `stable.mp3` | 快捷语音·稳了：这局稳稳的，甭担心呗 |
| `thanks.mp3` | 快捷语音·承让/胜利：承让啦，谢谢呗 |
| `again.mp3` | 快捷语音·再来一局/失败：再来一局呗，多有意思 |
| `roast_praise.mp3` | 快捷语音·夸赞（粗口）：我操！你这牌打的太牛逼了 |
| `roast_pass.mp3` | 快捷语音·不要/过（粗口）：操他妈，不要，过！ |
| `roast_cantbeat.mp3` | 快捷语音·管不住（粗口）：我了个操，管不住 |
| `roast_bomb.mp3` | 快捷语音·炸炸炸（粗口）：我尼玛，炸炸炸！ |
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
