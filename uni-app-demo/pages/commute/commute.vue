<template>
  <view class="page">
    <view class="card">
      <view class="row" @click="chooseWork">
        <text class="row-icon">🏢</text>
        <view class="row-main">
          <text class="row-label">工作地点</text>
          <text class="row-value" :class="{ active: workName }">{{ workName || '点击选择工作地点' }}</text>
        </view>
        <text class="row-arrow">›</text>
      </view>

      <view class="block">
        <text class="block-label">出行方式</text>
        <view class="chips">
          <view class="chip" :class="{ active: mode === 'walking' }" @click="mode = 'walking'">🚶 步行</view>
          <view class="chip" :class="{ active: mode === 'transit' }" @click="mode = 'transit'">🚇 公交地铁</view>
          <view class="chip" :class="{ active: mode === 'driving' }" @click="mode = 'driving'">🚗 驾车</view>
        </view>
      </view>

      <view class="block">
        <text class="block-label">可接受通勤时长</text>
        <view class="chips">
          <view v-for="m in minuteOptions" :key="m" class="chip" :class="{ active: maxMinutes === m }" @click="maxMinutes = m">{{ m ? '≤' + m + '分钟' : '不限' }}</view>
        </view>
      </view>

      <view class="block">
        <text class="block-label">排序偏好</text>
        <view class="chips">
          <view class="chip" :class="{ active: sortBy === 'commute' }" @click="sortBy = 'commute'">通勤最短</view>
          <view class="chip" :class="{ active: sortBy === 'value' }" @click="sortBy = 'value'">性价比</view>
          <view class="chip" :class="{ active: sortBy === 'balanced' }" @click="sortBy = 'balanced'">综合推荐</view>
        </view>
      </view>

      <view class="match-btn" @click="doMatch">开始匹配</view>
    </view>

    <view class="result-head" v-if="matched">
      <text>匹配到 {{ results.length }} 套房源</text>
      <text class="source">{{ usingAmap ? '高德实时通勤' : '估算通勤' }}</text>
    </view>

    <view v-if="loading" class="tips">正在计算通勤...</view>
    <view v-else-if="!results.length" class="tips">选择工作地点后，点「开始匹配」</view>
    <view v-else class="list">
      <view class="card item" v-for="h in results" :key="h.id" @click="goDetail(h.id)">
        <view class="thumb">{{ h.title.slice(0, 1) }}</view>
        <view class="info">
          <view class="name">{{ h.title }}</view>
          <view class="meta">{{ h.address_name }}</view>
          <view class="commute">⏱ {{ h.durationMin }} 分钟 · {{ h.distanceKm }} km</view>
          <view class="bottom">
            <text class="price">¥{{ h.price }}<text>/月</text></text>
            <text class="score">匹配度 {{ h.scoreText }}</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import { fetchCommute } from '../../utils/request'

export default {
  data() {
    return {
      workName: '', workLat: null, workLng: null,
      mode: 'transit', maxMinutes: 30, sortBy: 'commute',
      minuteOptions: [15, 30, 45, 0],
      results: [], loading: false, matched: false, usingAmap: false
    }
  },
  methods: {
    chooseWork() {
      uni.chooseLocation({
        success: (r) => {
          this.workName = r.name || r.address
          this.workLat = r.latitude
          this.workLng = r.longitude
        }
      })
    },
    async doMatch() {
      if (!this.workLat) return uni.showToast({ title: '请先选择工作地点', icon: 'none' })
      this.loading = true
      this.matched = false
      const res = await fetchCommute({
        workLat: this.workLat, workLng: this.workLng,
        mode: this.mode, maxMinutes: this.maxMinutes, sortBy: this.sortBy
      })
      this.results = res.data || []
      this.usingAmap = !!res.usingAmap
      this.loading = false
      this.matched = true
    },
    goDetail(id) {
      uni.navigateTo({ url: '/pages/detail/detail?id=' + id })
    }
  }
}
</script>

<style scoped>
.page { padding: 28rpx; background: #f5f6fa; min-height: 100vh; box-sizing: border-box; }
.card { background: #fff; border-radius: 28rpx; padding: 12rpx 30rpx 30rpx; box-shadow: 0 10rpx 30rpx rgba(107,109,250,0.07); }
.row { display: flex; align-items: center; padding: 26rpx 0; border-bottom: 1rpx solid #f0f2f5; }
.row-icon { font-size: 38rpx; margin-right: 20rpx; }
.row-main { flex: 1; display: flex; flex-direction: column; }
.row-label { font-size: 22rpx; color: #94a3b8; }
.row-value { font-size: 28rpx; color: #94a3b8; margin-top: 4rpx; }
.row-value.active { color: #1a1a2e; font-weight: 600; }
.row-arrow { color: #cbd5e1; font-size: 36rpx; }
.block { margin-top: 30rpx; }
.block-label { font-size: 26rpx; color: #64748b; }
.chips { display: flex; flex-wrap: wrap; margin-top: 16rpx; }
.chip { font-size: 24rpx; color: #64748b; background: #f5f6fa; border-radius: 30rpx; padding: 14rpx 26rpx; margin: 0 14rpx 14rpx 0; }
.chip.active { background: linear-gradient(135deg, #6b6dfa, #8b8cff); color: #fff; font-weight: 600; }
.match-btn { margin-top: 16rpx; height: 92rpx; line-height: 92rpx; text-align: center; border-radius: 46rpx; background: linear-gradient(135deg, #6b6dfa, #8b8cff); color: #fff; font-size: 30rpx; font-weight: 700; }
.result-head { display: flex; justify-content: space-between; margin: 30rpx 4rpx 18rpx; font-size: 26rpx; color: #64748b; }
.source { font-size: 22rpx; color: #94a3b8; }
.tips { text-align: center; color: #94a3b8; font-size: 26rpx; padding: 80rpx 0; }
.list { padding-bottom: 40rpx; }
.item { display: flex; margin-bottom: 20rpx; }
.thumb { width: 150rpx; height: 130rpx; border-radius: 16rpx; background: #f0f0ff; color: #6b6dfa; font-size: 48rpx; font-weight: 800; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.info { flex: 1; margin-left: 20rpx; }
.name { font-size: 30rpx; font-weight: 700; color: #1a1a2e; }
.meta { font-size: 22rpx; color: #94a3b8; margin-top: 6rpx; }
.commute { font-size: 24rpx; color: #6b6dfa; font-weight: 600; margin-top: 10rpx; }
.bottom { display: flex; justify-content: space-between; align-items: center; margin-top: 10rpx; }
.price { font-size: 30rpx; font-weight: 800; color: #6b6dfa; }
.price text { font-size: 20rpx; font-weight: 400; color: #8b8cff; }
.score { font-size: 22rpx; color: #22c55e; background: #f0fdf4; padding: 4rpx 12rpx; border-radius: 20rpx; }
</style>