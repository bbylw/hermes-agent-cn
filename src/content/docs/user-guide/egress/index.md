---
title: 出站代理
sidebar_position: 1
---

# 出站代理

面向远程终端沙箱的可选出站凭证注入防火墙。沙箱里只保存不透明的代理令牌，真正的 API 密钥永远不会离开宿主机。

- [iron-proxy](./iron-proxy) —— 来自 [ironsh/iron-proxy](https://github.com/ironsh/iron-proxy) 的单二进制 TLS 拦截代理，由 `hermes egress` 懒加载并管理。
