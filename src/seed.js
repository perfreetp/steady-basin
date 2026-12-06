import { getDB } from './db';

export const SEED_ACTIONS = [
  {
    code: 'SQ-01', name: '杠铃后蹲', group: '下肢力量',
    keypoints: [
      { joint: '髋关节', angle: 85, note: '下蹲底部髋角≤90°,髋低于膝' },
      { joint: '膝关节', angle: 80, note: '底部膝角约80°,膝不过度内扣' },
      { joint: '躯干', angle: 45, note: '躯干前倾约45°,核心绷紧不塌腰' }
    ]
  },
  {
    code: 'DL-01', name: '硬拉', group: '下肢力量',
    keypoints: [
      { joint: '髋关节', angle: 120, note: '起始髋角约120°,蹬地伸髋发力' },
      { joint: '腰椎', angle: 0, note: '全程腰椎中立,禁止弓腰' },
      { joint: '肩胛', angle: 0, note: '杠铃贴小腿,肩胛位于杠正上方' }
    ]
  },
  {
    code: 'BP-01', name: '卧推', group: '上肢力量',
    keypoints: [
      { joint: '肘关节', angle: 75, note: '底部肘角约75°,前臂垂直地面' },
      { joint: '肩关节', angle: 45, note: '上臂与躯干夹角约45°,勿过度外展' }
    ]
  },
  {
    code: 'PC-01', name: '高翻', group: '爆发力',
    keypoints: [
      { joint: '髋关节', angle: 170, note: '二次发力充分伸髋,接近180°' },
      { joint: '膝关节', angle: 90, note: '接杠前蹲膝角约90°,肘抬高' }
    ]
  },
  {
    code: 'LU-01', name: '负重箭步蹲', group: '下肢力量',
    keypoints: [
      { joint: '前膝', angle: 90, note: '前腿膝角90°,膝对准脚尖方向' },
      { joint: '躯干', angle: 0, note: '躯干垂直地面,不前倾' }
    ]
  },
  {
    code: 'PU-01', name: '引体向上', group: '上肢力量',
    keypoints: [
      { joint: '肘关节', angle: 40, note: '顶端肘角≤40°,下颌过杠' },
      { joint: '肩关节', angle: 180, note: '底部充分悬垂,禁止摆动借力' }
    ]
  }
];

export async function seedIfEmpty() {
  const db = await getDB();
  const count = await db.count('benchmarks');
  if (count === 0) {
    const tx = db.transaction('benchmarks', 'readwrite');
    for (const a of SEED_ACTIONS) await tx.store.put({ ...a, videoBlob: null });
    await tx.done;
  }
}
