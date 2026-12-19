# T05 工作台复演说明

演示只使用虚拟活动与示意图。请在 Apple 芯片 Mac 上使用 Python 3.12，安装 Xcode 命令行工具。PDF 使用本机系统的黑体（简体），不分发字体文件。建议在虚拟环境中操作。

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m unittest discover -s tests -v
DY_DATA="$(mktemp -d)" DY_PORT=18926 DY_LOCAL_ONLY=1 .venv/bin/python -B server.py --open
```

仅本机复演时，在同一个浏览器中点「手机打卡码 → 预览手机端」需要允许局域网连接。要复演实际双端，请去掉 DY_LOCAL_ONLY 后重新启动，连接可信 Wi-Fi。不要把局域网地址或实时码放进公开材料。演示版的合成记录和复核人均有模拟标记。

1. 进入「场序」，查看江岸咖啡活动的布置、点位和物料。点开主舞台关联报价，再从「点算」返回点位。
2. 在「点算」试改五处，核对重复、漏报、尺寸、单价和数量，修正到与基准一致。
3. 师傅端选择 A01，先提交蓝色错版。电脑查看参考与实拍，填写模拟复核人、岗位和具体原因，再退回。手机补交陶橙版本，电脑重新核对并填写通过的具体依据。
4. 在「进度报告」核对异常优先顺序。检查 C05 退回、C02 未决、C04 缺照，以及 A01 的新决定和历史决定。导出 PDF、Excel、长图或复制图文。查看打印预览。复核人是本人手工登记，不是经证件或账号认证的电子签名。
5. 程序不会编造旧记录中缺失的签认。原决定可补录一次，保留原决定时间并单列补录时间；补录不反转结果。未提交的点位只列缺图。演示环境不证明实体场馆识别准确率或真机通知送达率。

## 可选增强功能

不安装模型或中转组件也能用本机设计、核价、人工验收和决策单。系统 Vision 组件在首次启动时由 Swift 编译。图像语义比对额外使用 CLIP 和 ONNX Runtime，未装时界面降级为保守提示。完整结构与来源见 README。要复现语义模式，下载指定仓库版本的 onnx/vision_model_quantized.onnx 为 engine/vision.onnx，将对应的 macOS arm64 ONNX Runtime 1.32.0 动态库放在 engine/libonnxruntime.1.dylib，执行 sh engine/build.sh。文本向量已提供。需要跨网时，在 connect/cloudflared 放入官方 Apple Silicon 版本并赋予执行权限，用 --remote 启动；临时入口须由项目负责人同意开启。跨网只传手机需要的数据，不会把完整决策报告开放给手机端。

## 目录

- server.py 负责项目版本、照片、校验、补录及导出权限。
- decisions.py 把打卡与人工决定按轮次配对，生成 PDF、Excel、长图和复制素材。空图和缺签保留明确状态。
- web/app.js 和 web/suite.css 是工作台页面。src 中保留方案设计与核价的可编辑代码，前端资源已经构建。
- agents.py、bridge.py、connect 处理协作与临时手机入口。tests 使用临时项目，不连接正式项目。
