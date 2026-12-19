# 第 27 题 · 点算｜物料清单与报价核查

[▶ 在线播放 · 1080p](https://yizhongzhang1227-ops.github.io/saig-t05/demo/27/)　·　[直接试用](https://yizhongzhang1227-ops.github.io/saig-t05/?tab=quote)　·　[下载 MP4](https://yizhongzhang1227-ops.github.io/saig-t05/demo/27/demo.mp4)

[观看或下载本题独立实录 · 04:27](demo.mp4)　·　[分题验收时间表](分题验收时间表.txt)　·　[演示源码](https://github.com/yizhongzhang1227-ops/saig-t05/tree/b4f2d8ee6db5d72e842653dfb204e6efc25ac0a1)

核对一张仍有 12 行的报价单，找出漏报、重复及三处计量和价格差异。修正后核对税额与大写。

如 GitHub 无法预览视频或附件，请进入文件页点击 **Download raw file** 下载后打开。

## 模拟交付样例

先看 CSV 中的待核记录，再对照修正后的工作簿。定价全部来自演示项目的虚构价表，未使用客户历史报价。

- [点算-模拟差异](点算-模拟差异.csv) · CSV
- [点算-模拟报价与物料](点算-模拟报价与物料.xlsx) · XLSX

## 五张实测截图

| 用户界面 | 后台数据 |
| --- | --- |
| [前端-1-五处差异](前端-1-五处差异.png) | [后端-1-原单后台明细](后端-1-原单后台明细.png) |
| [前端-2-税率及大小写](前端-2-税率及大小写.png) | [后端-2-修正结果落盘](后端-2-修正结果落盘.png) |
| [前端-3-修正后总价](前端-3-修正后总价.png) | 　 |

后台图为本题隔离测试中的服务响应及本机项目记录的只读摘要，隐去内部访问凭据。

## 说明与复演

[项目说明](项目说明.txt)　·　[逐段讲稿](讲稿.txt)　·　[版本与三轮核验](版本与核验.txt)　·　[AI 使用与引用](引用与实测.md)　·　[宣传图](宣传图.png)

[复演指南](https://github.com/yizhongzhang1227-ops/saig-t05/blob/b4f2d8ee6db5d72e842653dfb204e6efc25ac0a1/REPLAY.md)　·　[模型、依赖与来源](https://github.com/yizhongzhang1227-ops/saig-t05/blob/b4f2d8ee6db5d72e842653dfb204e6efc25ac0a1/CITATIONS.md)　·　[返回三题目录](../README.md)
