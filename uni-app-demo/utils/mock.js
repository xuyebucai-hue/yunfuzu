export const mockHouses = [
  { id: 'h1', title: '温泉小区 朝南大主卧', price: 1800, address_name: '吴航街道 · 温泉小区', lat: 26.0745, lng: 119.2965, tags: ['近地铁', '精装修'], image: '' },
  { id: 'h2', title: '首占镇 两室整租', price: 2600, address_name: '首占镇 · 阳光家园', lat: 26.1080, lng: 119.3180, tags: ['朝南', '有阳台'], image: '' },
  { id: 'h3', title: '航城街道 地铁口一居', price: 1500, address_name: '航城街道 · 地铁一号线旁', lat: 26.0520, lng: 119.3100, tags: ['近地铁', '押一付一'], image: '' },
  { id: 'h4', title: '营前街道 精装合租', price: 900, address_name: '营前街道 · 青年公寓', lat: 26.0300, lng: 119.3400, tags: ['独立卫浴'], image: '' }
]

export function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371, rad = (d) => d * Math.PI / 180
  const dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}