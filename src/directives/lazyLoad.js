/** IntersectionObserver 触底懒加载指令：v-lazy-load="callback" */
export const lazyLoad = {
  mounted(el, binding) {
    if (typeof binding.value !== 'function') return
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) binding.value()
        }
      },
      { rootMargin: '240px 0px' }
    )
    io.observe(el)
    el._lazyIO = io
  },
  unmounted(el) {
    el._lazyIO?.disconnect()
  }
}
