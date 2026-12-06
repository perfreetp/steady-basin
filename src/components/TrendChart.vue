<template>
  <div class="chart-wrap">
    <div v-if="loading" class="skeleton chart-skeleton" aria-label="走势图加载中"></div>
    <div v-show="!loading" ref="el" class="chart-box" role="img" :aria-label="`${stationName}近48小时水情走势`"></div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import * as echarts from 'echarts'
import dayjs from 'dayjs'

const props = defineProps({
  points: { type: Array, default: () => [] },
  station: { type: Object, default: () => ({}) },
  loading: { type: Boolean, default: false }
})

const el = ref(null)
let chart = null
let ro = null

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function buildOption() {
  const text = cssVar('--text-2') || '#5a6b7f'
  const border = cssVar('--border') || '#dde5f0'
  const brand = cssVar('--brand') || '#0b6e99'
  const warning = cssVar('--level-warning-color') || '#e0492d'
  const guarantee = cssVar('--level-guarantee-color') || '#b31942'
  const attention = cssVar('--level-attention-color') || '#d9820b'

  const times = props.points.map((p) => dayjs(p.ts).format('MM-DD HH:mm'))
  const levels = props.points.map((p) => p.water_level)
  const flows = props.points.map((p) => p.flow)

  const markLines = []
  if (props.station.attention_level != null) {
    markLines.push({ yAxis: props.station.attention_level, name: '警戒准备', lineStyle: { color: attention, type: 'dashed' }, label: { formatter: '准备 {c}', color: attention } })
  }
  if (props.station.warning_level != null) {
    markLines.push({ yAxis: props.station.warning_level, name: '警戒', lineStyle: { color: warning, type: 'dashed' }, label: { formatter: '警戒 {c}', color: warning } })
  }
  if (props.station.guarantee_level != null) {
    markLines.push({ yAxis: props.station.guarantee_level, name: '保证', lineStyle: { color: guarantee, type: 'dashed' }, label: { formatter: '保证 {c}', color: guarantee } })
  }

  return {
    animationDuration: 350,
    grid: { left: 48, right: 56, top: 42, bottom: 56, containLabel: true },
    tooltip: {
      trigger: 'axis',
      confine: true,
      valueFormatter: (v) => (v == null ? '—' : Number(v).toFixed(2))
    },
    legend: {
      data: ['水位 (米)', '流量 (m³/s)'],
      top: 4,
      textStyle: { color: text }
    },
    xAxis: {
      type: 'category',
      data: times,
      boundaryGap: false,
      axisLabel: { color: text, hideOverlap: true },
      axisLine: { lineStyle: { color: border } }
    },
    yAxis: [
      {
        type: 'value',
        name: '水位(米)',
        nameTextStyle: { color: text },
        axisLabel: { color: text },
        splitLine: { lineStyle: { color: border, type: 'dashed' } }
      },
      {
        type: 'value',
        name: '流量',
        nameTextStyle: { color: text },
        axisLabel: { color: text },
        splitLine: { show: false }
      }
    ],
    series: [
      {
        name: '水位 (米)',
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: levels,
        lineStyle: { width: 2.5, color: brand },
        itemStyle: { color: brand },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: brand + '33' },
            { offset: 1, color: brand + '05' }
          ])
        },
        markLine: { symbol: 'none', data: markLines }
      },
      {
        name: '流量 (m³/s)',
        type: 'line',
        smooth: true,
        showSymbol: false,
        yAxisIndex: 1,
        data: flows,
        lineStyle: { width: 1.8, color: text, type: 'dashed' },
        itemStyle: { color: text }
      }
    ]
  }
}

function render() {
  if (!chart) return
  chart.setOption(buildOption(), true)
}

onMounted(() => {
  chart = echarts.init(el.value)
  render()
  // 容器宽度变化（旋转屏、侧栏开合、窗口拖动）时自适应
  ro = new ResizeObserver(() => chart?.resize())
  ro.observe(el.value)
  // 亮暗/流域换肤后重绘，颜色全部来自 CSS 变量
  const observer = new MutationObserver(() => render())
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-basin'] })
  el.value._themeObserver = observer
})

onBeforeUnmount(() => {
  el.value?._themeObserver?.disconnect()
  ro?.disconnect()
  chart?.dispose()
  chart = null
})

watch(() => [props.points, props.station], render, { deep: true })
</script>

<style scoped>
.chart-wrap {
  position: relative;
  width: 100%;
}
.chart-skeleton {
  width: 100%;
  height: 340px;
  border-radius: 14px;
}
@media (max-width: 720px) {
  .chart-skeleton { height: 260px; }
}
</style>
