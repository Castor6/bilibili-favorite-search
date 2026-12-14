# B 站收藏夹快搜

在 B 站视频页按 **E** 打开收藏弹窗，输入收藏夹名称、拼音或首字母即可实时筛选。用 **↑ ↓** 移动、**空格** 勾选、**回车** 确认。

**[安装或更新脚本](https://raw.githubusercontent.com/Castor6/bilibili-favorite-search/main/bilibili-favorite-search.user.js)** · [安装篡改猴](https://www.tampermonkey.net/)

## 安装和更新

1. 启用篡改猴（Tampermonkey）。如果 Chrome 提示需要权限，请在篡改猴扩展详情中打开「允许用户脚本」。
2. 点击上方安装链接，在篡改猴中确认「安装」或「更新」。
3. 刷新已打开的 B 站视频页，按 E 试用。鼠标点击「收藏」也会显示搜索框。

从本地安装的 1.0.0 或 1.0.1 需要手动点一次上方链接更新。自 1.0.2 起，篡改猴可以按其更新设置从 GitHub 检查新版本。其他设备也可以使用同一个安装链接。

## 使用示例

假设有两个收藏夹「绘画」和「绘画入门」。输入 `hh` 可以看到两项，按 **↓** 移到第二项。也可以继续输入 `r`，让列表只留下「绘画入门」。

看到「加载中」时可以先输入搜索词、按方向键。等 B 站返回列表，脚本会按你的输入定位，用蓝色标出当前收藏夹名称。请在列表出现后再按空格和回车，加载期间的勾选和提交操作不会被执行。

| 按键 | 作用 |
| --- | --- |
| E | 使用 B 站原生快捷键打开弹窗，自动聚焦搜索框 |
| ↑ / ↓ | 移到上一项或下一项，首尾循环 |
| 空格 | 勾选或取消当前项，并选中搜索词，方便直接输入下一个关键词 |
| Enter | 触发原生「确定」按钮，按钮可用时才会提交 |
| Esc | 关闭弹窗，放弃未提交的改动 |

筛选保留已勾选的其他收藏夹。输入法选词时，空格和回车交给输入法处理。搜索框之外保留播放器原有快捷键。

## 运行范围与隐私

仅在 `https://www.bilibili.com/video/*` 的顶层页面运行。脚本读取原生弹窗中的列表并在浏览器内匹配，不上传收藏夹名称或搜索词。确认收藏仍由 B 站原有按钮处理。页面结构变化可能影响脚本。

## 本地开发

使用 Node.js 20 或更高版本。

```sh
npm ci
npm test
```

编辑 `src/search.js`，运行 `npm run build` 生成根目录的安装文件和版本信息文件。测试会先构建，再用模拟弹窗检查搜索、键盘和输入法行为，不操作真实账号。

发布新版本时运行 `npm version patch --no-git-tag-version` 和 `npm test`。将源码、版本文件和生成的 `.user.js`、`.meta.js` 一起提交到 main。篡改猴通过 [@updateURL](https://www.tampermonkey.net/documentation.php#meta:updateURL) 检查版本，通过 [@downloadURL](https://www.tampermonkey.net/documentation.php#meta:downloadURL) 获取完整脚本。

拼音转换使用 [pinyin-pro](https://github.com/zh-lx/pinyin-pro)，构建时将库及其 MIT 许可声明嵌入安装文件。
