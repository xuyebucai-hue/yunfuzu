const { execFileSync } = require('child_process')
const path = require('path')

const suites = ['util.test.js', 'userAuth.test.js', 'orderOps.test.js']
let failed = 0

for (const file of suites) {
  console.log('\n▶ ' + file)
  try {
    execFileSync(process.execPath, [path.join(__dirname, file)], { stdio: 'inherit' })
    console.log('PASS ' + file)
  } catch (e) {
    failed += 1
    console.error('FAIL ' + file)
  }
}

if (failed) {
  console.error('\n' + failed + ' suite(s) failed')
  process.exit(1)
}

console.log('\nAll tests passed: ' + suites.length + ' suites')
