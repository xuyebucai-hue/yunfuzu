const cloud = require("wx-server-sdk");
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const MAX_LIMIT = 100;

exports.main = async (event, context) => {
  try {
    const countResult = await db.collection("houses").count();
    const total = countResult.total;
    
    const batchTimes = Math.ceil(total / MAX_LIMIT);
    const tasks = [];
    for (let i = 0; i < batchTimes; i++) {
      tasks.push(
        db.collection("houses").orderBy("createTime", "desc").skip(i * MAX_LIMIT).limit(MAX_LIMIT).get()
      );
    }
    
    const results = await Promise.all(tasks);
    let houses = [];
    results.forEach((res) => {
      houses = houses.concat(res.data);
    });
    
    return { code: 0, data: houses, total: houses.length };
  } catch (err) {
    return { code: 500, error: err.message };
  }
};
