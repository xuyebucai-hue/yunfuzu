<template>
  <view class="page" v-if="house">
    <view class="hero">
      <view class="hero-title">{{ house.title }}</view>
      <view class="hero-price">¥{{ house.price }}<text>/月</text></view>
    </view>

    <view class="sheet">
      <view class="tags">
        <text v-for="t in house.tags" :key="t">{{ t }}</text>
      </view>

      <view class="row">
        <text class="label">位置</text>
        <text class="value">{{ house.address_name }}</text>
      </view>
      <view class="row">
        <text class="label">房源编号</text>
        <text class="value">{{ house.id }}</text>
      </view>

      <view class="desc">
        这是 uni-app（Vue3）示例的房源详情页，演示数据绑定、生命周期与路由参数传递。
      </view>
    </view>
  </view>

  <view v-else class="tips">加载中...</view>
</template>

<script>
import { findHouse } from '../../utils/request'

export default {
  data() {
    return { house: null }
  },
  async onLoad(options) {
    const res = await findHouse(options.id)
    this.house = res.data
  }
}
</script>

<style scoped>
.page { background: #f5f6fa; min-height: 100vh; }
.hero { background: linear-gradient(150deg, #6b6dfa, #a5a6ff); padding: 60rpx 40rpx 90rpx; color: #fff; }
.hero-title { font-size: 40rpx; font-weight: 800; line-height: 1.4; }
.hero-price { font-size: 44rpx; font-weight: 800; margin-top: 20rpx; }
.hero-price text { font-size: 24rpx; font-weight: 400; }
.sheet { margin: -48rpx 30rpx 0; background: #fff; border-radius: 28rpx; padding: 34rpx; box-shadow: 0 12rpx 30rpx rgba(0,0,0,0.06); }
.tags { margin-bottom: 20rpx; }
.tags text { font-size: 22rpx; color: #6b6dfa; background: #f0f0ff; padding: 6rpx 16rpx; border-radius: 10rpx; margin-right: 10rpx; }
.row { display: flex; padding: 24rpx 0; border-bottom: 1rpx solid #f0f2f5; }
.label { width: 150rpx; font-size: 26rpx; color: #94a3b8; }
.value { flex: 1; font-size: 28rpx; color: #1a1a2e; }
.desc { margin-top: 26rpx; font-size: 26rpx; color: #475569; line-height: 1.8; }
.tips { text-align: center; color: #94a3b8; font-size: 26rpx; padding: 120rpx 0; }
</style>