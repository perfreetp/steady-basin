import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  { path: '/', redirect: '/m' },
  {
    path: '/m',
    name: 'mobile-home',
    component: () => import('../views/mobile/MediaSelectView.vue'),
    meta: { title: '应急处置卡', role: 'responder' },
  },
  {
    path: '/m/card/:mediaType',
    name: 'mobile-card',
    component: () => import('../views/mobile/CardFillView.vue'),
    meta: { title: '处置卡填报', role: 'responder' },
  },
  {
    path: '/m/records',
    name: 'mobile-records',
    component: () => import('../views/mobile/MyRecordsView.vue'),
    meta: { title: '我的处置记录', role: 'responder' },
  },
  {
    path: '/m/records/:id',
    name: 'mobile-record-detail',
    component: () => import('../views/mobile/RecordDetailView.vue'),
    meta: { title: '处置记录详情', role: 'responder' },
  },
  {
    path: '/d',
    name: 'desktop-dashboard',
    component: () => import('../views/desktop/DashboardView.vue'),
    meta: { title: '值班调度台', role: 'dispatcher' },
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 }
  },
})

export default router
