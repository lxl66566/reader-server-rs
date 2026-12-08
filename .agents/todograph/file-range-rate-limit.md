---
id: file-range-rate-limit
description: /file 免全局限流的细化：按认证用户设分片预算，替代整路由豁免
status: open
priority: 2
type: task
created_at: 2026-12-07T11:09:57.625986104Z
updated_at: 2026-12-07T11:09:57.625986104Z
---
现状：/file 整路由挂载在限流层之外，原因是 pdf.js 打开大书时会并发拉取大量 Range 分片，全局 20rps/70burst 会让打开直接 429 失败。

可改进：
- 对认证用户的分片请求设独立预算（更高 rps），仅未认证请求维持全局限流，兼顾滥用防护
- 或对 pdf.js 打开大书时的顶层页树 dict 预取风暴做服务端缓解

另外：pdf.js 6 对扁平页树 PDF 首次 getPage 会预取全部顶层 kid dict（并发 range 请求 ≈ 页数），大书可考虑上传时线性化（linearize）以换取真正的按需打开。