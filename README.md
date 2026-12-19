# T05 活动工作台 · 浏览器交互评审版

| 赛题 | 直接体验 | 复演路线 |
| --- | --- | --- |
| 26 场序 | [活动布置](https://yizhongzhang1227-ops.github.io/saig-t05/?tab=plan) | 调整方案、选择木调礼堂、切换平面与鸟瞰，生成新项目后回到场序导出方案包。 |
| 27 点算 | [报价核对](https://yizhongzhang1227-ops.github.io/saig-t05/?tab=quote) | 试改五处、刷新、逐行修正，核对原单大小写和税率，下载工作簿。 |
| 28 点验 | [验收与打卡](https://yizhongzhang1227-ops.github.io/saig-t05/?tab=home) | 点击右上角模拟打卡，进入主舞台师傅端，先用蓝色错版试打卡，返回负责人复核、退回整改、补拍，通过后导出进度报告。 |

本页面基于[交互版本 712189c](https://github.com/yizhongzhang1227-ops/saig-t05/tree/712189c7f71f0b3071ff5ecbd00248332ac3fbf9)制作。请使用支持 WebGL、IndexedDB 的现代浏览器及模拟材料，勿录入真实照片和个人信息。数据只写入当前浏览器，刷新后保留，清理网站数据后不再保留。不同设备各自独立。选择「新演示」创建新的测试项目，保留已有项目。

- 场序、点算使用原项目的前端场景和核价逻辑。点验支持同一浏览器不同标签切换角色和联动。网页版比较缩略图冷暖色比例，由人判断是否通过。进度表导出为文字工作簿，PDF 和长图含图片。
- 跨设备通知、手机配对、完整的 CLIP 和 Apple Vision 比对、带嵌图的工作簿及服务端存储，请按[源码复演说明](https://github.com/yizhongzhang1227-ops/saig-t05/blob/712189c7f71f0b3071ff5ecbd00248332ac3fbf9/REPLAY.md)启动完整版本。
- [三题视频、示例和验收资料](https://github.com/yizhongzhang1227-ops/saig-t05/tree/review-20261219) · [技术来源与 AI 使用](https://github.com/yizhongzhang1227-ops/saig-t05/blob/712189c7f71f0b3071ff5ecbd00248332ac3fbf9/CITATIONS.md)

网页版由 OpenAI Codex 辅助开发和测试。场地示例来自 Poly Haven 的 CC0 素材，打卡示例使用项目自制示意图，第三方软件许可见 vendor。


## 外观与 AI 复核建议

页首可在原生、跟随系统、浅色和深色之间切换。场序、点算和点验的「AI 复核建议」按问题类别选择 DeepSeek V4.1 Flash 1214 [11] 预先生成的离线示例。网页版不调用实时服务，不上传工程与照片。实时建议请按[主线说明](https://github.com/yizhongzhang1227-ops/saig-t05#readme)启动本机服务。
