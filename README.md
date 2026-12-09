# LLM API 鉴真（渠道成分与计费真实性）

一个可自托管的 Web 工具：填入中转站 / 第三方 LLM 接口的 **Base URL** 与 **API Key**，选择一个或多个模型（可从 `/v1/models` 拉取后点选，也可手动输入），运行渠道成分检测并输出报告，多个模型时再给出并排对比矩阵：

按厂商（Claude / OpenAI / Gemini / GLM / Kimi / DeepSeek）运行协议保真、流式语法、usage 计费算术、参数校验、思考与工具、上下文阶梯、分词器指纹、身份与注入检测等用例，给出加权「成分得分」、关键问题标记与结论。

支持 OpenAI **Chat Completions**（`/v1/chat/completions`）、OpenAI **Responses**（`/v1/responses`）、Anthropic **Messages**（`/v1/messages`）与 **Gemini Native**（`/v1beta/models/{model}:generateContent` / `:streamGenerateContent?alt=sse`）四种协议，可自动识别也可显式锁定（见下文「接口协议」）。界面为简体中文，适配手机。

> 没有 Key 也能体验：页面上点击「使用演示端点」，会使用内置的模拟上游 `/api/mock/v1`。它包含 6 家厂商的正常渠道（`claude-sonnet-4.6`、`gpt-5.4`、`gemini-3.6-flash`、`glm-5.3`、`kimi-k3`、`deepseek-flash`）与两个掺假渠道：`claude-opus-4.8`（OpenAI 格式转换 + Claude Code 逆向，实际是另一家模型）和 `deepseek-v4-pro`（低精度量化的自部署后端，实际是另一个模型、窗口只有 128K、usage 不完整）。

## 快速开始

需要 Node.js ≥ 22。

```bash
npm install
npm run dev          # 开发模式，http://localhost:43117
```

生产运行（单条命令）：

```bash
npm install && npm run serve     # 构建 + 启动，默认端口 43117（可用 PORT 覆盖）
```

### Docker

```bash
docker build -t llm-api-checker .
docker run -d -p 43117:3000 --name llm-api-checker llm-api-checker
# 或
docker compose up -d
```

打开 <http://localhost:43117>。

### 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `43117`（Docker 内为 `3000`） | 监听端口 |
| `ALLOW_PRIVATE_TARGETS` | 开发模式允许，生产模式禁止 | 设为 `1` 允许检测 localhost / 内网地址（例如本机的 one-api、new-api）。公网部署建议保持禁止，避免被当作 SSRF 跳板 |
| `MAX_CONCURRENT_CHECKS` | `20` | 单实例同时进行的检测任务上限（设为 `0` 表示不限制；客户端取消/断开后会立即释放槽位） |

## 隐私与安全

- API Key（含可选的对照官方 Key）只放在发往本服务后端的请求体里，由后端在本次检测期间转发给对应接口（`Authorization: Bearer`，Messages 协议同时带 `x-api-key`，Gemini 带 `x-goog-api-key`），**不写日志、不落盘、不回传**；进度流和报告中出现的 Key 会被替换为 `[REDACTED]`。
- 后端代理可以避开浏览器的跨域限制，但也意味着服务端会访问任意 URL：生产模式默认拒绝内网 / 回环地址，且不跟随重定向。
- 指纹默认约 27 次请求；渠道成分检测按清单不同约 150–400 次请求，其中上下文阶梯会发送数十万 token 的长请求（可用「上下文阶梯档位上限」控制），模型数会成倍放大请求量。这些都会产生真实费用，可在清单里按需取消。

## 接口协议

表单顶部的「接口协议」有五个选项：

- **自动识别**（默认）：按模型名自动选择探测顺序（Claude 优先 Messages，Gemini 优先 generateContent，其余按 Chat → Responses → Messages → Gemini 顺序各发一条最短请求），用第一个可用的协议运行通用成分用例，其余用例按厂商原生协议进行；若探测时前面的协议不可用（例如渠道只开放 `/v1/responses` 或 `/v1beta/models/{model}:generateContent`），成分检测也会锁定到探测出的协议。
- **Chat Completions / Responses / Anthropic Messages / Gemini Native**（显式选择）：全程锁定所选端点。成分检测只发这一种生成请求，失败时直接报错，**不会回退或改用其他协议**。Gemini 原生协议会自动将 `/v1` 映射为 `/v1beta`、使用 `x-goog-api-key` 鉴权（遇到 `AIza...` 官方密钥时自动不附带 `Authorization: Bearer`）。成分检测中只适用于其他协议的用例会标注「仅适用于 …；协议已锁定为 …，按设置跳过」。跳过项过多导致证据不足时，结论为「无法判定」而不是「官方」。
- 需要在固定协议的同时跑厂商原生用例，可在成分检测设置里打开「允许厂商原生协议（跨协议）」。开启后，成分检测可调用所选协议以外的厂商原生端点。

**Base URL 规范化**：只写到域名（`https://api.example.com`）时补 `/v1`（Gemini 原生请求自动转为 `/v1beta`）；写到 `/v1` 或 `/v1beta` 原样使用；粘贴完整端点（`…/v1/chat/completions`、`…/v1/responses`、`…/v1/messages`、`…/v1beta/models/{model}:generateContent`）时去掉端点后缀，并且：自动识别模式下直接使用该端点对应的协议并锁定（报告显示「按 URL 推断」）；显式选择了不同协议时拒绝开始并提示冲突。

演示端点支持用 Key 模拟单协议渠道：Key 中包含 `only-chat`、`only-responses`、`only-messages` 或 `only-gemini` 时仅开放对应生成端点，其余返回 404。`GET /api/mock/_log`（带同一个 Key）返回该 Key 按路径统计的请求次数（Key 只以哈希形式驻留内存），可用来确认检测没有发出其他协议的请求。

## 多模型与并发

一次最多选 12 个模型，所有模型共享一个「全局并发」上限（1–16）同时检测。结果页给出综合评分、成分得分、关键问题、总耗时与请求数的对比，点击模型名查看完整报告。

## 渠道成分检测

每个模型按厂商使用对应的用例清单（默认按模型名判断，也可手动指定渠道类型）。清单在「用例清单」对话框中按分组列出，每条用例显示权重与标签（前置 / 不计分 / 关键 / 收尾 / 默认不勾选 / 官方链路特征 / 需对照端点），可按厂商一键「默认 / 全选 / 全不选」或按分组勾选。

| 厂商 | 用例数 | 主要分组 |
| --- | --- | --- |
| Claude（Messages） | 70 | 连通性、协议保真、流式、高级特性、身份 / 成分、压力、计费真实性 |
| OpenAI（Chat / Responses） | 30 | 连通性、协议保真、流式、高级特性、身份 / 成分 |
| Gemini（generateContent） | 30 | 连通性、协议保真、流式、高级特性、身份 / 成分 |
| GLM | 64 | 端点画像、usage 计费完整性、与官方对照（精度 / 性能）、上下文窗口、参数校验、思考、工具、流式、身份 / 成分、压力 |
| Kimi | 59 | 同上，另有请求签名、缓存选项、动态加载工具、Partial 续写 |
| DeepSeek | 57 | 同上，另有硬盘缓存、logprobs、Beta 前缀续写 / FIM、Anthropic 格式端点、Responses API |

**用例结果**：通过 / 警告 / 失败 / 跳过 / 只记录。**成分得分** = Σ(权重 × 结果分) ÷ Σ 权重（通过 1、警告 0.5、失败 0，跳过与只记录不计入）。出现关键问题标记（模型被替换、usage 造假、上下文被截断、疑似低精度、Claude Code 逆向；要求官方链路模式下还有非官方后端、协议转换层、注入系统提示）或关键用例失败时，结论封顶为「检出关键问题」。

**评分模式**（GLM / Kimi / DeepSeek）：

- **官方等价（允许自部署）**：只看模型、上下文、思考、计费、精度、性能是否与官方一致；官方链路特征（id 形态、错误码、参数校验、/models、响应头等）只记录、不计分、不封顶。
- **要求官方链路**：在等价基础上，官方链路特征按各自权重计分，非官方后端 / 协议转换层 / 注入系统提示也会封顶结论。

**精度综合判定**：精度题组（随机串复制、排序、字段召回、逐项变换、算术链）、长上下文多针召回、KV 缓存差分复制、贪心分歧、思考画像、分词计数等用例各自给出「强 / 弱 / 无」精度证据，强证据 2 分、弱证据 1 分，合计 ≥ 4 才判疑似低精度。

**usage 审计**：本次运行中的每个 200 响应都会被记录，收尾用例统一检查 `total = prompt + completion`、`cached ≤ prompt`、`hit + miss = prompt`、`reasoning ≤ completion`、有输出则 `completion ≥ 1` 等不变量，算术不成立判 usage 造假。

**Claude 用例与官方行为对齐**（以经官方订阅交叉验证的接口实测为准，2026-11）：缓存类用例的文本长度按型号高于最小可缓存前缀（Opus 4.6 / 4.5、Haiku 4.5 为 4096 token，Opus 4.7 为 2048，新一代 512）；`thinking.display` 的合法取值为 `summarized` / `omitted` / `updates`；fast mode 只记录（官方对未开通或不支持的型号也静默接受 `speed`、不回显 `usage.speed`）；thinking 块绑定只在实测稳定拒绝前缀改动的 Opus 5.5 上严格判定（改历史消息与加 system 都 400），其余型号官方按账号创建时间分批强制，只记录；淘汰工具版本的报错不再点名模型，改为核对官方工具类型列表；Anthropic 直连响应应带 `usage.service_tier / inference_geo / iterations` 与顶层 `stop_details / context_management / input_transformations / safeguard_results`；Opus 5 与 Haiku 5.5 关闭思考时 `effort=xhigh` 必 400；新增服务端 `code_execution_20260521` 用例。

**计费真实性（基准对照，Claude）**：不需要官方 Key。用例按 Claude Code 的请求形态（约 1.8 万 token 的三段 system 与 14 个工具定义、带 `cache_control` 的用户消息）发送与仓库自带官方计费基准**逐字节一致**的请求，并要求模型给出**逐字固定**的输出（`OK`、one～twenty、one～three hundred、one～one thousand）或用 `max_tokens` 截断。输出与基准不一致的样本作废；有效样本比对上报的上下文总量（input + 缓存写入 + 缓存读取）、output、缓存字段，按官方价折算账单倍数。

| 用例 | 默认 | 请求数 | 内容 |
| --- | --- | --- | --- |
| 基础上下文 | ✓ | 6 | 冷启动、原样重发、同前缀极短 / 短 / 长输出、max_tokens=512 截断 |
| 不带缓存标记 | ✓ | 2 | 去掉 cache_control 连发两次，出现缓存 token 即为编造 |
| 非流式 | ✓ | 2 | 非流式路径的 usage |
| 上下文梯度 | | 15 | 额外 1 万～16 万 token 代码上下文，发现随上下文变化的膨胀与封顶 |
| 内容类型 | | 6 | 中文 / 英文 / JSON 各约 3 万 token，发现按字符估算 token 的渠道 |
| 1 小时缓存 | | 2 | ttl=1h 的写入档位与计价 |
| 多轮 Agent 会话 | | 9 | 固定的 8 轮工具调用历史，逐轮命中前缀缓存，对应 Claude Code 写代码的常态 |
| 计费汇总与场景推算 | ✓（收尾） | 0 | 汇总膨胀中位数、冷启动 / 缓存命中账单倍数，并分段插值推算「Claude Code 写代码」「长文档问答」的账单倍数 |

上下文误差超过 0.5% + 10 token、output 误差超过 3% + 30 token（思考 token 的自然波动）即判偏差，明显偏离（上下文 > 2%、output 或账单 > 10%）或不遵守 `max_tokens` 标记为 usage 造假。基准目前覆盖 `claude-opus-5-5`，采集方法、维度与重新采集步骤见 [scripts/billing-baseline/README.md](scripts/billing-baseline/README.md)，素材来源与许可见 `src/data/billing-baseline/NOTICE.md`。

**分词器指纹**：用差分计数探针测出上游分词器，并与 62 类开源分词器的真实计数比对，对照各厂商官方分词器（OpenAI o200k、Gemini Gemma 3、GLM-5 / GLM-4、Kimi、DeepSeek-V3 词表）。

**可选输入**：填写「对照官方端点」后启用对照类用例（分词计数比对、贪心分歧、吞吐 / 首字延迟对比、工具定义计数、精度题组 ΔS 等）；填写「第二模型」后启用两个模型名是否同一后端的判断。「上下文阶梯档位上限」控制长上下文用例的最大长度（默认 256K，设为 1M 才会验证 1M 窗口顶部）。

## 综合评分

综合评分取渠道成分得分；检出关键问题时最高为 40 分。有效用例不足或协议限制导致证据不足时，不显示综合评分。

## 项目结构

```
src/app/page.tsx                    页面入口
src/app/api/check/route.ts          检测接口（NDJSON 流式进度）
src/app/api/models/route.ts         代理拉取 /v1/models
src/app/api/mock/[...path]/         内置演示上游（Chat / Responses / Messages / Gemini 及各厂商专有接口）
src/lib/checker/client.ts           四种协议的请求构造与 SSE 解析（TTFT、usage）
src/lib/checker/tokenizer.ts        分词器探测流程
src/lib/checker/run.ts              协议识别、并发调度、多模型、综合评分
src/lib/composition/                渠道成分检测：用例引擎、各协议请求、通用用例与 OpenAI 兼容用例库
src/lib/composition/cases/          各厂商用例清单（claude / openai / gemini / glm / kimi / deepseek）
src/lib/composition/billing/        计费真实性用例：基准请求构造规范（spec.ts）与比对 / 汇总（cases.ts）
src/lib/mock/                       演示上游：各厂商协议与参数规则、正常与掺假渠道
src/app/api/cases/route.ts          用例清单接口
src/lib/vendor/tokenizer/           分词器后验模块
src/data/tokenizer_bank.json        分词器库
src/data/billing-baseline/          官方计费基准（claude-opus-5.5.json）与固定素材（system / 工具 / 语料 / Agent 剧本）
scripts/billing-baseline/           计费基准采集与汇总脚本（Python，维护者使用）
```
