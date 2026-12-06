<template>
  <div class="login-page">
    <form class="panel login-card" @submit.prevent="submit">
      <div class="login-brand">
        <span class="brand-mark">💧</span>
        <h1>水务编辑端登录</h1>
      </div>
      <p class="muted" style="text-align: center; margin-top: 0">
        流域水情门户内容管理与发布审核
      </p>

      <div v-if="auth.error" class="error-box">{{ auth.error }}</div>

      <div class="field">
        <label for="username">用户名</label>
        <input id="username" v-model="username" class="input" autocomplete="username" required />
      </div>
      <div class="field">
        <label for="password">密码</label>
        <input id="password" v-model="password" type="password" class="input" autocomplete="current-password" required />
      </div>
      <button class="btn btn-primary" style="width: 100%" :disabled="auth.loading" type="submit">
        {{ auth.loading ? '登录中…' : '登 录' }}
      </button>

      <div class="demo-hint">
        <p>演示账号（本地模拟服务）：</p>
        <p>编辑：<code>editor / editor123</code>（维护内容、提交发布）</p>
        <p>值班主管：<code>supervisor / supervisor123</code>（确认或驳回发布）</p>
      </div>
    </form>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const username = ref('editor')
const password = ref('editor123')

async function submit() {
  try {
    const user = await auth.login(username.value, password.value)
    router.push(route.query.redirect || (user.role === 'supervisor' ? '/admin/publish' : '/admin/stations'))
  } catch {
    /* 错误已在 store 中记录 */
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 20px;
  background: linear-gradient(135deg, var(--brand) 0%, var(--brand-2) 100%);
}
.login-card {
  width: 100%;
  max-width: 400px;
  padding: 28px 26px;
}
.login-brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}
.login-brand h1 {
  font-size: 20px;
  margin: 0;
}
.login-brand .brand-mark {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: var(--brand);
  color: #fff;
  display: grid;
  place-items: center;
  font-size: 20px;
}
.demo-hint {
  margin-top: 18px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--surface-2);
  font-size: 12.5px;
  color: var(--text-2);
  line-height: 1.8;
}
.demo-hint p { margin: 0; }
code {
  background: var(--surface);
  padding: 1px 6px;
  border-radius: 6px;
  border: 1px solid var(--border);
}
</style>
