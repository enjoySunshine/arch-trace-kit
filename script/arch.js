const Module = require("module")
const path = require("path")

const root = path.resolve(__dirname, "..")
const mapped = {
  "@jscad/modeling": path.join(root, "packages/modeling"),
  "@jscad/array-utils": path.join(root, "packages/utils/array-utils"),
  "@jscad/io-utils": path.join(root, "packages/io/io-utils")
}
const resolveFilename = Module._resolveFilename
Module._resolveFilename = function (request, parent, isMain, options) {
  if (Object.prototype.hasOwnProperty.call(mapped, request)) {
    return resolveFilename.call(this, mapped[request], parent, isMain, options)
  }
  return resolveFilename.call(this, request, parent, isMain, options)
}

const modeling = require("../packages/modeling")
const deserializerPath = require.resolve("../packages/io/dxf-deserializer/index.js")

const dxf = (body) => `0\nSECTION\n2\nENTITIES\n${body}0\nENDSEC\n0\nEOF\n`

const knot = (v) => `40\n${v}\n`
const weight = (v) => `41\n${v}\n`
const cp = (x, y) => `10\n${x}\n20\n${y}\n30\n0\n`

const spline = (degree, knots, controls, weights) => {
  let src = `0\nSPLINE\n70\n8\n71\n${degree}\n72\n${knots.length}\n73\n${controls.length}\n74\n0\n`
  knots.forEach((k) => { src += knot(k) })
  if (weights) weights.forEach((w) => { src += weight(w) })
  controls.forEach((p) => { src += cp(p[0], p[1]) })
  return src
}

const read = (name, body) => {
  delete require.cache[deserializerPath]
  const deserializer = require(deserializerPath)
  try {
    const loaded = deserializer.deserialize({ output: "geometry" }, dxf(body))
    const shape = (Array.isArray(loaded) ? loaded : [loaded]).filter(Boolean)[0]
    if (!shape) {
      console.log(name, "ERR")
      return
    }
    const box = modeling.measurements.measureBoundingBox(shape)
    const pts = modeling.geometries.path2.toPoints(shape)
    const q = pts[Math.floor(pts.length / 4)]
    console.log(name, JSON.stringify(box), JSON.stringify(q))
  } catch (e) {
    console.log(name, "ERR")
  }
}

read("拱线", spline(2, [0, 0, 0, 1, 1, 1], [[0, 0], [5, 10], [10, 0]]))
read("弯线", spline(3, [0, 0, 0, 0, 1, 1, 1, 1], [[0, 0], [0, 8], [10, 8], [10, 0]]))
read("压弧", spline(2, [0, 0, 0, 1, 1, 1], [[1, 0], [1, 1], [0, 1]], [1, 0.5, 1]))
read("两段", spline(3, [0, 0, 0, 0, 0.5, 1, 1, 1, 1], [[0, 0], [0, 4], [5, 4], [10, 4], [10, 0]]))
read("直样", spline(1, [0, 0, 1, 1], [[0, 0], [10, 0]]))
read("原线", `0\nLINE\n10\n0\n20\n0\n30\n0\n11\n3\n21\n0\n31\n0\n`)
