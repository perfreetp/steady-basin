import { createRouter, createWebHistory } from 'vue-router'
import { getToken } from '@/api/http.js'

const routes = [
  {
    path: '/',
    component: () => import('@/layouts/PublicLayout.vue'),
    children: [
      { path: '', name: 'home', component: () => import('@/views/public/HomeView.vue') },
      { path: 'station/:id', name: 'station', component: () => import('@/views/public/StationView.vue') },
      { path: 'alerts', name: 'alerts', component: () => import('@/views/public/AlertsView.vue') },
      { path: 'faq', name: 'faq', component: () => import('@/views/public/FaqView.vue') },
      { path: 'announcements', name: 'announcements', component: () => import('@/views/public/AnnouncementsView.vue') }
    ]
  },
  {
    path: '/admin/login',
    name: 'admin-login',
    component: () => import('@/views/admin/LoginView.vue')
  },
  {
    path: '/admin',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/admin/stations' },
      { path: 'stations', name: 'admin-stations', component: () => import('@/views/admin/StationsView.vue') },
      { path: 'alerts', name: 'admin-alerts', component: () => import('@/views/admin/AlertsView.vue') },
      { path: 'faqs', name: 'admin-faqs', component: () => import('@/views/admin/FaqsView.vue') },
      { path: 'announcements', name: 'admin-announcements', component: () => import('@/views/admin/AnnouncementsView.vue') },
      { path: 'publish', name: 'admin-publish', component: () => import('@/views/admin/PublishView.vue') },
      { path: 'history', name: 'admin-history', component: () => import('@/views/admin/HistoryView.vue') }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 }
  }
})

router.beforeEach((to) => {
  if (to.meta.requiresAuth && !getToken()) {
    return { name: 'admin-login', query: { redirect: to.fullPath } }
  }
  if (to.name === 'admin-login' && getToken()) {
    return { path: '/admin' }
  }
  return true
})

export default router
