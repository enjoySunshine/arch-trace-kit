const test = require('ava')

const { measurements, geometries } = require('@jscad/modeling')

const { deserialize } = require('../index')

//
// Test suite for DXF SPLINE (NURBS) deserialization
//
const dxf = (body) => `0
SECTION
2
ENTITIES
${body}0
ENDSEC
0
EOF
`

const knot = (v) => `40
${v}
`

const weight = (v) => `41
${v}
`

const controlPoint = (x, y) => `10
${x}
20
${y}
30
0
`

const spline = (degree, knots, controls, weights) => {
  let body = `0
SPLINE
70
8
71
${degree}
72
${knots.length}
73
${controls.length}
74
0
`
  knots.forEach((k) => {
    body += knot(k)
  })
  if (weights) {
    weights.forEach((w) => {
      body += weight(w)
    })
  }
  controls.forEach((p) => {
    body += controlPoint(p[0], p[1])
  })
  return body
}

//
// The five spline rows used by script/arch.js. The quarter point is
// points[Math.floor(points.length / 4)] of the resulting path, which for
// the quarter-aligned parameter grid is the curve evaluated at u = 1/4.
//
const splineCases = [
  {
    name: '拱线',
    body: spline(2, [0, 0, 0, 1, 1, 1], [[0, 0], [5, 10], [10, 0]]),
    box: [[0, 0, 0], [10, 5, 0]],
    quarter: [2.5, 3.75]
  },
  {
    name: '弯线',
    body: spline(3, [0, 0, 0, 0, 1, 1, 1, 1], [[0, 0], [0, 8], [10, 8], [10, 0]]),
    box: [[0, 0, 0], [10, 6, 0]],
    quarter: [1.5625, 4.5]
  },
  {
    name: '压弧',
    body: spline(2, [0, 0, 0, 1, 1, 1], [[1, 0], [1, 1], [0, 1]], [1, 0.5, 1]),
    box: [[0, 0, 0], [1, 1, 0]],
    quarter: [0.9230769230769231, 0.3076923076923077]
  },
  {
    name: '两段',
    body: spline(3, [0, 0, 0, 0, 0.5, 1, 1, 1, 1], [[0, 0], [0, 4], [5, 4], [10, 4], [10, 0]]),
    box: [[0, 0, 0], [10, 4, 0]],
    quarter: [1.5625, 3.5]
  },
  {
    name: '直样',
    body: spline(1, [0, 0, 1, 1], [[0, 0], [10, 0]]),
    box: [[0, 0, 0], [10, 0, 0]],
    quarter: [2.5, 0]
  }
]

test('ASCII DXF SPLINE entities deserialize to paths with correct bounds and quarter points', (t) => {
  splineCases.forEach((c) => {
    const loaded = deserialize({ output: 'geometry' }, dxf(c.body))
    const shape = (Array.isArray(loaded) ? loaded : [loaded]).filter(Boolean)[0]
    t.truthy(shape, `${c.name} should produce a geometry`)

    const box = measurements.measureBoundingBox(shape)
    const points = geometries.path2.toPoints(shape)
    const quarter = points[Math.floor(points.length / 4)]

    t.deepEqual(box, c.box, `${c.name} bounding box`)
    t.deepEqual(quarter, c.quarter, `${c.name} quarter point`)
  })
})

test('ASCII DXF rational SPLINE weights participate in the evaluated points', (t) => {
  const weighted = splineCases[2] // 压弧: weights [1, 0.5, 1]
  const loaded = deserialize({ output: 'geometry' }, dxf(weighted.body))
  const shape = loaded[0]
  const points = geometries.path2.toPoints(shape)
  const quarter = points[Math.floor(points.length / 4)]

  // 12/13 and 4/13 as printed by JavaScript, proving the weights entered
  // the rational NURBS evaluation.
  t.is(quarter[0], 0.9230769230769231)
  t.is(quarter[1], 0.3076923076923077)
})

test('ASCII DXF SPLINE entities translate to JSCAD path scripts', (t) => {
  const src = deserialize({ output: 'script' }, dxf(splineCases[2].body))
  t.true(src.indexOf('geometries.path2.fromPoints') > 0)
  t.true(src.indexOf('0.9230769230769231') > 0)
  t.true(src.indexOf('0.3076923076923077') > 0)
})
