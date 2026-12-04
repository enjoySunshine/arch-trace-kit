/*
## License

Copyright (c) 2017-2019 Z3 Development https://github.com/z3dev

All code released under MIT license

*/

//
// DXF SPLINE entities describe a NURBS curve (non-uniform rational
// B-spline). The reader collects the group codes into a spline object:
//   group 71: degree of the curve (obj.fvia)
//   group 72: number of knots (obj.fvib)
//   group 73: number of control points (obj.fvic)
//   group 40: knot values, in order (obj.knots)
//   group 41: weights, one per control point (obj.weights, optional)
//   group 10/20/30: control point coordinates (obj.pptxs/pptys/pptzs)
//
// The curve is evaluated with the Cox-de Boor recursion and discretized
// into an ordered list of 2D points suitable for geometries.path2.
//

//
// Default number of parameter intervals used to discretize a spline.
// The value is a multiple of four, so the point at index
// Math.floor((segments + 1) / 4) of the resulting list is the sample
// taken at one quarter of the parameter domain.
//
const DEFAULT_SEGMENTS = 64

//
// Evaluate the i-th B-spline basis function of the given degree at u
// using the Cox-de Boor recursion.
//
const basisValue = (i, degree, u, knots) => {
  if (degree === 0) {
    const inSpan = knots[i] <= u && u < knots[i + 1]
    // the final knot span is closed on the upper end knot
    const atFinalKnot = u === knots[knots.length - 1] && knots[i] <= u && u <= knots[i + 1]
    return (inSpan || atFinalKnot) ? 1 : 0
  }

  let value = 0

  const leftDenominator = knots[i + degree] - knots[i]
  if (leftDenominator !== 0) {
    value += ((u - knots[i]) / leftDenominator) * basisValue(i, degree - 1, u, knots)
  }

  const rightDenominator = knots[i + degree + 1] - knots[i + 1]
  if (rightDenominator !== 0) {
    value += ((knots[i + degree + 1] - u) / rightDenominator) *
      basisValue(i + 1, degree - 1, u, knots)
  }

  return value
}

//
// Evaluate the (possibly rational) NURBS curve at the given parameter.
// spline: { degree, knots, controlPoints: [[x, y], ...], weights: [number, ...] | null }
// returns [x, y]
//
const evaluateSpline = (spline, u) => {
  const { degree, knots, controlPoints, weights } = spline

  let x = 0
  let y = 0
  let weightSum = 0

  for (let i = 0; i < controlPoints.length; i++) {
    const basis = basisValue(i, degree, u, knots)
    const weight = weights === null || weights === undefined ? 1 : weights[i]
    const weightedBasis = basis * weight

    x += weightedBasis * controlPoints[i][0]
    y += weightedBasis * controlPoints[i][1]
    weightSum += weightedBasis
  }

  if (weightSum === 0) {
    // outside the valid knot domain; fall back to the first control point
    return [controlPoints[0][0], controlPoints[0][1]]
  }

  return [x / weightSum, y / weightSum]
}

//
// Normalize the object collected by the DXF reader into a spline descriptor.
//
const splineDataFromObject = (obj) => {
  const degree = typeof obj.fvia === 'number' && Number.isFinite(obj.fvia) ? obj.fvia : 0
  const knots = Array.isArray(obj.knots) ? obj.knots.slice() : []

  const xs = Array.isArray(obj.pptxs) ? obj.pptxs : []
  const ys = Array.isArray(obj.pptys) ? obj.pptys : []
  const zs = Array.isArray(obj.pptzs) ? obj.pptzs : []

  const controlPoints = xs.map((x, i) => [x, ys[i] === undefined ? 0 : ys[i], zs[i] === undefined ? 0 : zs[i]])

  let weights = Array.isArray(obj.weights) ? obj.weights.slice() : null
  if (weights === null || weights.length !== controlPoints.length) {
    // weights only apply when one weight is provided per control point
    weights = null
  }

  return { degree, knots, controlPoints, weights }
}

//
// Convert a parsed DXF SPLINE object into an ordered array of [x, y] points.
// The parameter grid spans the valid B-spline domain
// [knots[degree], knots[knots.length - degree - 1]] and is sampled at
// `segments` equal intervals (default DEFAULT_SEGMENTS).
//
const splineToPoints = (obj, options) => {
  const settings = options || {}
  const segments = typeof settings.splineSegments === 'number' && settings.splineSegments >= 4
    ? Math.floor(settings.splineSegments)
    : DEFAULT_SEGMENTS

  const data = splineDataFromObject(obj)
  const { degree, knots } = data

  if (knots.length < degree + 2 || data.controlPoints.length < degree + 1) {
    // malformed spline: expose the control polygon instead of failing
    return data.controlPoints.map((point) => [point[0], point[1]])
  }

  const domainStart = knots[degree]
  const domainEnd = knots[knots.length - degree - 1]

  const points = []
  for (let i = 0; i <= segments; i++) {
    const u = domainStart + (domainEnd - domainStart) * (i / segments)
    const point = evaluateSpline(data, u)
    points.push([point[0], point[1]])
  }
  return points
}

module.exports = {
  DEFAULT_SEGMENTS,
  basisValue,
  evaluateSpline,
  splineDataFromObject,
  splineToPoints
}
