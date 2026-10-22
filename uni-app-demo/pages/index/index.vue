<template>
  <view class="page">
    <view class="hero">
      <view class="hero-title">云福租</view>
      <view class="hero-sub">找房，从这里开始</view>
    </view>

    <view class="search">
      <input v-model="keyword" placeholder="搜索小区 / 房源" confirm-type="search" @confirm="load" />
      <text class="search-btn" @click="load">搜索</text>
    </view>

    <view class="section-title">为你推荐</view>

    <view v-if="loading" class="tips">加载中...</view>
    <view v-else-if="!list.length" class="tips">暂无房源</view>
    <view v-else class="list">
      <view class="card" v-for="h in list" :key="h.id" @click="goDetail(h.id)">
        <view class="thumb">{{ h.title.slice(0, 1) }}</view>
        <view class="info">
          <view class="name">{{ h.title }}</view>
          <view class="meta">{{ h.address_name }}</view>
          <view class="tags">
            <text v-for="t in h.tags" :key="t">{{ t }}</text>
          </view>
          <view class="price">¥{{ h.price }}<text>/月</text></view>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import { fetchHouses } from '../../utils/request'

export default {
  data() {
    return { keyword: '', list: [], loading: true }
  },
  onLoad() { this.load() },
  methods: {
    async load() {
      this.loading = true
      const res = await fetchHouses({ keyword: this.keyword })
      this.list = res.data || []
      this.loading = false
    },
    goDetail(id) {
      uni.navigateTo({ url: '/pages/detail/detail?id=' + id })
    }
  }
}
</script>

<style scoped>
.page { padding: 32rpx; background: #f5f6fa; min-height: 100vh; box-sizing: border-box; }
.hero { background: linear-gradient(135deg, #6b6dfa, #8b8cff); border-radius: 28rpx; padding: 40rpx; color: #fff; box-shadow: 0 16rpx 34rpx rgba(107,109,250,0.28); }
.hero-title { font-size: 44rpx; font-weight: 800; letter-spacing: 4rpx; }
.hero-sub { font-size: 24rpx; opacity: 0.9; margin-top: 10rpx; }
.search { display: flex; align-items: center; background: #fff; border-radius: 44rpx; padding: 10rpx 10rpx 10rpx 30rpx; margin-top: 28rpx; box-shadow: 0 6rpx 18rpx rgba(0,0,0,0.05); }
.search input { flex: 1; font-size: 28rpx; height: 68rpx; }
.search-btn { background: linear-gradient(135deg, #6b6dfa, #8b8cff); color: #fff; font-size: 26rpx; padding: 16rpx 32rpx; border-radius: 36rpx; }
.section-title { font-size: 30rpx; font-weight: 700; color: #1a1a2e; margin: 34rpx 4rpx 18rpx; }
.tips { text-align: center; color: #94a3b8; font-size: 26rpx; padding: 80rpx 0; }
.list { padding-bottom: 40rpx; }
.card { display: flex; background: #fff; border-radius: 20rpx; padding: 20rpx; margin-bottom: 20rpx; box-shadow: 0 2rpx 12rpx rgba(107,109,250,0.06); }
.card:active { transform: scale(0.98); }
.thumb { width: 150rpx; height: 130rpx; border-radius: 16rpx; background: #f0f0ff; color: #6b6dfa; font-size: 48rpx; font-weight: 800; display: flex; align-items: center; justify-content: center; }
.info { flex: 1; margin-left: 20rpx; }
.name { font-size: 30rpx; font-weight: 700; color: #1a1a2e; }
.meta { font-size: 22rpx; color: #94a3b8; margin-top: 6rpx; }
.tags { margin-top: 10rpx; }
.tags text { font-size: 20rpx; color: #6b6dfa; background: #f0f0ff; padding: 4rpx 12rpx; border-radius: 8rpx; margin-right: 8rpx; }
.price { font-size: 30rpx; font-weight: 800; color: #6b6dfa; margin-top: 10rpx; }
.price text { font-size: 20rpx; font-weight: 400; color: #8b8cff; }
</style>