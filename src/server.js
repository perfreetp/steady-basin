// 模拟远端服务端(真实部署时替换为 REST API 即可,同步层接口不变)
// 用 localStorage 持久化"服务器"状态,可模拟:在线回传、409 版本冲突、随机网络失败、队医在线改要点。

const KEY = 'fts-mock-server';

function state() {
  return JSON.parse(localStorage.getItem(KEY) || '{"records":{},"reviews":[],"annotations":[]}');
}
function save(s) {
  localStorage.setItem(KEY, JSON.stringify(s));
}
const delay = () => new Promise(r => setTimeout(r, 250 + Math.random() * 400));

let failRate = 0.15; // 模拟弱网失败率,同步中心可调
export const setFailRate = v => { failRate = v; };
export const getFailRate = () => failRate;

function maybeFail() {
  if (Math.random() < failRate) throw new Error('上行链路超时(模拟弱网失败)');
}

// 推送对照记录;服务器版本比本地基准版本新且未强制 → 409 冲突
export async function pushRecord(item, force = false) {
  await delay();
  maybeFail();
  const s = state();
  const ex = s.records[item.id];
  if (ex && !force && ex.version > (item.baseVersion || 0)) {
    return { status: 409, server: ex };
  }
  const rec = {
    id: item.id,
    ...item.payload,
    updatedBy: item.collectedBy,
    updatedAt: Date.now(),
    version: ex ? ex.version + 1 : 1
  };
  s.records[item.id] = rec;
  save(s);
  return { status: 200, record: rec };
}

// 推送队医审核结论/批注 —— 走同一条离线上传通道
export async function pushReview(item) {
  await delay();
  maybeFail();
  const s = state();
  s.reviews.push({ ...item.payload, by: item.collectedBy, ts: Date.now() });
  const r = s.records[item.payload.recordId];
  if (r) {
    r.review = item.payload.conclusion;
    r.reviewBy = item.collectedBy;
    r.version += 1;
    r.updatedAt = Date.now();
    r.updatedBy = item.collectedBy;
  }
  save(s);
  return { status: 200 };
}

// 模拟:队医在基地在线改了某条记录的要点 → 制造版本冲突
export async function doctorOnlineEdit(recordId, patch) {
  const s = state();
  const r = s.records[recordId];
  if (!r) return null;
  Object.assign(r, patch);
  r.version += 1;
  r.updatedAt = Date.now();
  r.updatedBy = '李队医(在线)';
  save(s);
  return r;
}

export function listServerRecords() {
  return Object.values(state().records).sort((a, b) => b.updatedAt - a.updatedAt);
}
export function getServerRecord(id) {
  return state().records[id] || null;
}
