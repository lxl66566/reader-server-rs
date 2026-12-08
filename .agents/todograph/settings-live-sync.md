---
id: settings-live-sync
description: 设置变更跨设备实时同步：经 WS 广播 settings 更新，免去刷新拉取
status: open
priority: 2
type: task
tags: [frontend, backend]
created_at: 2026-12-07T15:26:57.231306981Z
updated_at: 2026-12-07T15:26:57.231306981Z
---
现状：reading settings 仅在页面加载（登录后 createResource）时拉取，设备 A 改设置后设备 B 需刷新才能生效；进度已有 WS 广播，settings 无。

可改进：复用心跳 WS 通道，update_reading_settings 落库后向该用户其他在线设备广播 settings 变更（或提示拉取），前端 store 收到后应用。注意 guest（未登录）无 WS，维持现状即可。