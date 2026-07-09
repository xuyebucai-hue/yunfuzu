const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { longitude, latitude } = event; 
  try {
    // 使用 aggregate().geoNear() 才能在返回的结果中带上具体的距离数值！
    const result = await db.collection('houses').aggregate()
      .geoNear({
        distanceField: 'distance', // 将计算出的距离放进名为 'distance' 的字段中
        spherical: true,           // 声明是球面距离计算（更精准）
        near: db.Geo.Point(longitude, latitude), // 以用户当前位置为圆心
        query: { status: 0 },      // 过滤条件：只查待租房源
        maxDistance: 10000         // 搜索10公里以内
      })
      .end();

    // 注意：聚合查询返回的数据存放在 result.list 中
    return { code: 200, data: result.list } 
  } catch (err) {
    return { code: 500, error: err }
  }
}