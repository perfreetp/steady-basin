# 流域水情公众门户

面向社会公众的流域水情门户 + 水务人员编辑端。公众端在手机、平板、桌面自适应呈现实时水情；
编辑端维护站点、阈值、告警文案、问答与公告，内容经值班主管确认后发布，全程可追溯。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | Vue 3（`<script setup>`）+ Pinia + Vue Router + Vite |
| 图表 | ECharts 5（ResizeObserver 宽度自适应，独立分包懒加载） |
| 后端 | Express 4（本地模拟接口服务，无外部依赖） |
| 数据库 | Node 内置 `node:sqlite`（SQLite，落盘 `data/portal.sqlite`，免原生编译） |

## 快速开始

```bash
npm install
npm run seed     # 写入演示流域/12 站点/48 小时水情/公告/演示账号
npm run dev      # 同时启动接口服务(5191) 与 Vite(5174)
```

浏览器打开 http://127.0.0.1:5174 。

生产模式（构建后由 Express 托管静态资源与 SPA 回退）：

```bash
npm run build
npm start        # http://127.0.0.1:5191
```

### 演示账号

| 角色 | 用户名 | 密码 | 权限 |
| --- | --- | --- | --- |
| 内容编辑 | `editor` | `editor123` | 维护站点/文案/问答/公告，提交发布批次 |
| 值班主管 | `supervisor` | `supervisor123` | 确认发布或驳回（不能自己编辑内容） |

## 需求实现对照

**公众端**
- 首页按「流域 → 河道」分组展示各站当前水位、流量与警戒/保证水位对比
- 超警戒、超保证站点用醒目色条 + 分级徽章标出，并附通俗避险说明（服务端按实测水位生成）
- 走势图随容器宽度自适应（ResizeObserver + ECharts resize），阈值线直接画在图上
- 桌面宽屏三栏、平板两栏、手机单栏（CSS Grid 响应式断点 1024 / 720px）
- 长列表每页 4 张卡片，IntersectionObserver 触底加载；骨架屏与卡片同尺寸（188px），占位不抖动
- 亮色/暗色一键切换、按流域品牌色换肤；`index.html` 内联脚本在首帧前恢复 `data-theme/data-basin`，无白屏闪烁
- 公告栏与汛期提示按 `online_at/offline_at` 定时上下线，到点自动生效（30 秒轮询）

**编辑端（/admin）**
- 站点基础信息、三级警戒阈值、告警文案、常见问答、公告的增删改
- 编辑表单深度 watch 实时推送预览 store，右侧同时呈现手机外框与桌面三栏两种公众端效果
- 发布流：编辑保存为草稿 → 勾选提交批次 → 值班主管确认（快照冻结，批准时按快照落库）/ 驳回（必填原因）
- 发布后公众端下一次轮询（≤60 秒）或刷新立即看到新内容
- 「发布追溯」记录每次新建/修改/提交/确认/驳回的操作人、时间与字段级前后对比

**主题集中管理**
- 所有色值集中在 `src/theme/tokens.js`：中性语义色、四级水情色、四个流域品牌色
- **新增一个流域配色只需在 `BASIN_THEMES` 加一个键值对**，切换器选项、CSS 变量、亮暗双套配色自动生成，其余代码无需改动

## 目录结构

```
server/
  db.js            表结构（users/stations/readings/contents/announcements/发布批次/变更日志）
  seed.js          演示数据（node server/seed.js --reset 可随时重置）
  auth.js          会话 token 与角色中间件
  tick.js          每分钟实时水情 tick + 公告时间窗口判定
  index.js         全部公众端/编辑端接口与发布审核流
src/
  theme/tokens.js  ★ 全系统唯一定义配色的地方
  stores/          theme / auth / portal / admin / preview 五个 Pinia store
  views/public/    首页、站点走势、提示、问答、公告
  views/admin/     登录、站点、文案、问答、公告、发布确认、追溯
  components/      StationCard / SkeletonCard / TrendChart / 编辑端实时预览
```

## 主要接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/public/overview` | 按河道分组的站点实时水情与分级 |
| GET | `/api/public/stations/:id/trend` | 48 小时水位/流量走势 |
| GET | `/api/public/alerts` `/faqs` `/announcements` | 已发布内容（公告仅返回展示窗口内） |
| POST | `/api/auth/login` | 登录返回 token |
| * | `/api/admin/...` | 需 Bearer token，写操作限 editor，发布确认限 supervisor |
| POST | `/api/admin/publish/submit` | 编辑提交批次（冻结快照） |
| POST | `/api/admin/publish/:id/approve\|reject` | 主管确认/驳回 |
| GET | `/api/admin/history` | 字段级变更追溯 |
