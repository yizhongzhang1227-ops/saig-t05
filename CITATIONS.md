# T05 ｜ 分题实测、AI 使用及引用

初版 2.3，原始核心代码 6f405cd。下列验证于 2026 年 12 月 19 日在全新临时项目中进行。没有对接真实客户、款项或外部收件人。公开源码不含模型权重、真实图片、云端入口和运行数据。启动与可选增强组件见 [REPLAY.md](REPLAY.md)。

## 26 场序

用本地中文规则从简报抽取场地、人数、预算及配套条件，检查点位范围和重叠，比较配置后生成平面图、空间效果示意、物料与报价。三维场景用 Three.js 0.170.0 [1]，素材来自 [2][3] 或项目自制。方案生成使用本地规则。单独点击的复核建议见 [11]。示意图不作为实测场地或安全核定依据。

1. 旧仓展厅，16 × 22 米，80 席，8 个点位。导出包含五页提案、点位图、三张效果示意及五表工作簿。
2. 木调礼堂，14 × 19 米，40 人，20 组双人桌，8 个点位，报价与旧仓展厅分开。
3. 重录简报后回到旧仓展厅。刷新后重读项目，逐个核对点位编号、坐标与尺寸，逐行重算含税价。三个导出包均实际解压回读。操作时间只代表本机模拟运行。

## 27 点算

按物料行核算。计费面积取两位小数，金额用 JavaScript BigInt [4] 按分处理，逐行核算、求和再计税。检查以标准价格和点位需求为参照，不用生成式模型猜测价格。示例价格均为模拟值，未使用客户历史报价。

1. 五处差异同时出现，识别漏报、宽度、价格、数量和重复。刷新后逐条修正，再修复整单。另改大小写，两项均提示。
2. 小写正确、大写错误，独立提示一处。相同点位的不同物料不会被合并删除。
3. 修改税率、小写及大写，三处差异均被识别。修正后三轮均按工作簿逐行独立复算，模拟未税合计 16732.00、税率 6%、含税 17735.92。不同单据和录入错误仍可能需要人工处理。

## 28 点验

本机增强版采用 CLIP [5] 及量化 ONNX 图像编码器 [6]，结合 Apple Vision [7] 和本地颜色规则。对全图及中心区域提取特征，与预计算的场景描述向量比对。量化模型在 ONNX Runtime 1.32.0 执行。两类消息助手使用本地规则，复核建议单独调用 [11]。PDF 与 Excel 使用 [8][9]。

1. 电脑与手机浏览器上下文分离，提交蓝色舞台示意后，电脑收到色差提示并退回，手机刷新后意见保留。
2. 补交同场景的不同角度，未据全图距离直接判错。通过后由 4/8 变成 5/8。
3. 模拟两个打卡轮次、一次退回和一次通过。刷新并导出，PDF 五页，当前与历史两个工作表共嵌入 17 张图片。截图使用项目自制示意图，未使用项目现场照片。识别结果只作辅助，实物尺寸、数量与验收由人核对。未验证所有现场角度或手机锁屏推送。

## 来源与制作

- [1] Three.js contributors，Three.js r170，MIT。[项目版本](https://github.com/mrdoob/three.js/tree/r170)
- [2] Dimitrios Savva 摄影、Jarod Guest 后期，Poly Haven，CC0。[Events Hall Interior](https://polyhaven.com/a/events_hall_interior)
- [3] 同上，Poly Haven，CC0。[School Hall](https://polyhaven.com/a/school_hall)
- [4] ECMA International，ECMAScript BigInt。[语言规范](https://tc39.es/ecma262/#sec-ecmascript-language-types-bigint-type)
- [5] Radford et al. (2021). Learning Transferable Visual Models From Natural Language Supervision. ICML, PMLR 139, 8748–8763. [论文](https://proceedings.mlr.press/v139/radford21a.html)
- [6] OpenAI CLIP ViT-B/32，Xenova 转换，MIT。[固定修订 6b7c5237](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523)；[ONNX Runtime](https://onnxruntime.ai/)
- [7] Apple，Vision，VNGenerateImageFeaturePrintRequest，revision 2。[开发文档](https://developer.apple.com/documentation/vision/vngenerateimagefeatureprintrequest)
- [8] ReportLab，PDF 生成。[项目](https://www.reportlab.com/)
- [9] John McNamara，XlsxWriter，XLSX 生成。[文档](https://xlsxwriter.readthedocs.io/)
- [10] OpenAI Codex 辅助开发、测试、文字和版式。演示使用隔离项目的网页实录与只读结果，Playwright 采集，macOS Tingting 合成普通话旁白，FFmpeg 编码，包含剪辑和 AI 辅助制作。录屏与截图仅按赛事规则单独交付。


## 文字建议更新

场序在布置交接与预算复核间选择，点算在常规核对与报价差异间选择，点验在整改与验收交接间选择。电脑端点击「AI 复核建议」后，服务仅按类别向大模型发送预设问题。手机打卡和实际签认不调用该模型。

默认使用 DeepSeek V4.1 Flash 1214 [11]，赛事 API 标识为 `deepseek-v4.1-flash-1214`。本机服务可用时显示实时回答。公共页面、离线使用及请求失败时展示同模型预生成示例并明确标注。没有将权重或赛事密钥放入仓库。

[11] DeepSeek. [DeepSeek 官方版本说明，2026-12-14](https://api-docs.deepseek.com/zh-cn/news/news261214/)。赛事标识通过通道返回值另外核实。
