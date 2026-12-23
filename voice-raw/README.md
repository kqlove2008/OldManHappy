# 真人录音放置目录

每个角色一个文件夹，把录音按 `VOICE-RECORDING-SCRIPT.md` 里的文件名放进来，例如：

```text
voice-raw/dongbei_male/hurry.mp3
voice-raw/tianjin_female/bomb.mp3
```

然后运行 `node tools/import-voices.mjs`，脚本会把录音转换并替换到 `public/audio/voices/`。
没有提供的文件会保留现有 AI 占位音，不会报错。
