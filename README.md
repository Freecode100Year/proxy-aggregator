# proxy-aggregator

> 🌐 **自动聚合免费代理节点 · Auto-aggregating Free Proxy Nodes · Автоматический агрегатор прокси · 무료 프록시 노드 자동 집계**

---

## 🇨🇳 中文

基于 **Cloudflare Workers + KV** 构建的免费代理节点聚合工具。

- 每天北京时间 02:00 自动从多个 GitHub 公开仓库抓取最新节点
- 支持 `vmess` / `vless` / `ss` / `ssr` / `trojan` 多种协议
- 自动解析 Clash YAML 格式和纯文本 URI 格式订阅
- 网页按协议分类展示，支持一键复制单条 / 整类复制
- 无服务器架构，完全免费运行（Cloudflare 免费套餐）

### 部署方法

```bash
# 1. 安装 Wrangler
npm install -g wrangler

# 2. 登录 Cloudflare
wrangler login

# 3. 创建 KV 命名空间
wrangler kv namespace create PROXY_KV

# 4. 将返回的 ID 填入 wrangler.toml 中的 id 字段

# 5. 部署
wrangler deploy
```

---

## 🇬🇧 English

A free proxy node aggregator built on **Cloudflare Workers + KV**.

- Automatically fetches the latest nodes from multiple public GitHub repositories every day at 02:00 Beijing Time
- Supports `vmess` / `vless` / `ss` / `ssr` / `trojan` protocols
- Automatically parses both Clash YAML format and plain-text URI subscriptions
- Web UI displays nodes by protocol with one-click copy per node or per category
- Serverless architecture, runs completely free on Cloudflare's free tier

### Deployment

```bash
# 1. Install Wrangler
npm install -g wrangler

# 2. Login to Cloudflare
wrangler login

# 3. Create KV namespace
wrangler kv namespace create PROXY_KV

# 4. Fill the returned ID into the id field in wrangler.toml

# 5. Deploy
wrangler deploy
```

After deployment, visit `https://<your-worker>.workers.dev/refresh` once to trigger the first data fetch.

---

## 🇷🇺 Русский

Агрегатор бесплатных прокси-узлов на основе **Cloudflare Workers + KV**.

- Каждый день в 02:00 по пекинскому времени автоматически загружает актуальные узлы из нескольких публичных репозиториев GitHub
- Поддерживает протоколы `vmess` / `vless` / `ss` / `ssr` / `trojan`
- Автоматически разбирает форматы Clash YAML и URI в виде обычного текста
- Веб-интерфейс отображает узлы по протоколу с возможностью копирования одним нажатием
- Бессерверная архитектура, работает полностью бесплатно на тарифе Cloudflare Free

### Развёртывание

```bash
# 1. Установите Wrangler
npm install -g wrangler

# 2. Войдите в Cloudflare
wrangler login

# 3. Создайте пространство имён KV
wrangler kv namespace create PROXY_KV

# 4. Вставьте полученный ID в поле id файла wrangler.toml

# 5. Разверните
wrangler deploy
```

После развёртывания откройте `https://<your-worker>.workers.dev/refresh` для первоначальной загрузки данных.

---

## 🇰🇷 한국어

**Cloudflare Workers + KV** 기반의 무료 프록시 노드 자동 집계 도구입니다.

- 매일 베이징 시간 오전 02:00에 여러 공개 GitHub 저장소에서 최신 노드를 자동으로 수집
- `vmess` / `vless` / `ss` / `ssr` / `trojan` 프로토콜 지원
- Clash YAML 형식 및 일반 텍스트 URI 구독 자동 파싱
- 웹 UI에서 프로토콜별 노드 표시, 단일 노드 및 전체 카테고리 원클릭 복사 지원
- 서버리스 아키텍처로 Cloudflare 무료 플랜에서 완전 무료 운영

### 배포 방법

```bash
# 1. Wrangler 설치
npm install -g wrangler

# 2. Cloudflare 로그인
wrangler login

# 3. KV 네임스페이스 생성
wrangler kv namespace create PROXY_KV

# 4. 반환된 ID를 wrangler.toml의 id 필드에 입력

# 5. 배포
wrangler deploy
```

배포 후 `https://<your-worker>.workers.dev/refresh` 를 한 번 열어 첫 데이터 수집을 시작하세요.

---

## 📁 文件结构 / File Structure

```
proxy-aggregator/
├── wrangler.toml   # Cloudflare Workers 配置
└── worker.js       # 主逻辑（抓取 + KV + 页面渲染）
```

## ⚠️ 免责声明 / Disclaimer

本项目仅聚合公开来源的节点信息，不提供任何代理服务。请遵守所在地区的法律法规，仅用于合法用途。

This project only aggregates publicly available node information and does not provide any proxy service. Please comply with local laws and use it for lawful purposes only.
