// Рисует иконку (белая гантель на синем) без сторонних программ
import { deflateSync, crc32 } from 'node:zlib'
import { writeFileSync } from 'node:fs'
const rects = [[.34, .465, .32, .07], [.27, .33, .075, .34], [.655, .33, .075, .34], [.195, .39, .06, .22], [.745, .39, .06, .22]]
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data])
  const len = Buffer.alloc(4), crc = Buffer.alloc(4)
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
function png(n) {
  const raw = Buffer.alloc(n * (n * 3 + 1))
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + .5) / n, v = (y + .5) / n
    const on = rects.some(([a, b, w, h]) => u >= a && u < a + w && v >= b && v < b + h)
    raw.set(on ? [255, 255, 255] : [23, 105, 224], y * (n * 3 + 1) + 1 + x * 3)
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
for (const [f, n] of [['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) writeFileSync(`public/${f}.png`, png(n))
