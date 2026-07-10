# 每日计划提醒

一个面向 Android 的每日计划提醒应用。项目使用 React、Vite、TypeScript 和 Capacitor 构建，核心目标是帮助用户按每日计划定时学习、工作、休息和生活自律。

## 功能

- 多用户计划切换
- 文本模板导入每日计划
- 当前任务高亮显示
- 下一任务倒计时
- 到点提醒和前台音乐播放
- 支持导入本机 MP3 作为自定义提醒音
- 清爽、深色、儿童、学习、工作多套皮肤
- Android APK 打包支持

## 本地运行

```bash
npm install
npm run dev
```

浏览器打开：

```text
http://127.0.0.1:5173/
```

## 构建网页资源

```bash
npm run build
npm run lint
```

## Android 打包

首次准备或修改前端后同步 Android 工程：

```bash
npm run build
npx cap sync android
```

生成 debug APK：

```bash
cd android
./gradlew assembleDebug
```

生成结果通常位于：

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

## 音乐资源说明

仓库不包含音乐文件。请不要提交未确认授权的 MP3、音效素材或商用素材站资源。

如果需要启用内置默认铃声，请自行准备 MP3 文件并放入：

```text
public/music/
```

当前代码会尝试读取以下文件名：

```text
default-music.mp3
crisp-message.mp3
ipad-message.mp3
spring-bird.mp3
cartoon-message.mp3
```

如果没有这些文件，应用仍可运行，并会在播放失败时使用浏览器合成提示音作为兜底。

## 隐私说明

应用的计划数据、用户名称和自定义 MP3 目前保存在本机浏览器或 WebView 存储中，不会主动上传到服务器。Android 通知权限仅用于到点提醒。

## License

MIT
