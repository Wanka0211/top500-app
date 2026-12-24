// 折線圖座標計算，SVG 由樣板繪製 / Line chart geometry; the template draws the SVG
const WIDTH = 440;
const HEIGHT = 220;
const PAD = { top: 16, right: 20, bottom: 32, left: 64 };

// 取不小於 value 的整齊刻度上限（1、2、5 × 10 的次方）/ Smallest round axis limit (1, 2, or 5 × a power of 10) at or above value
function niceMax(value) {
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((n) => n * power).find((n) => n >= value);
}

// points：[{ index, value, label }]，index 是榜單由舊到新的位置；缺席的榜單會讓線段中斷
// points: [{ index, value, label }], where index is the list position from oldest to newest; the line breaks at missing lists
function lineChart(points, { names, ticks, inverted = false }) {
  const [low, high] = [ticks[0], ticks.at(-1)];
  const x = (index) => PAD.left + (index / (names.length - 1)) * (WIDTH - PAD.left - PAD.right);
  const y = (value) => {
    const ratio = (value - low) / (high - low);
    return PAD.top + (inverted ? ratio : 1 - ratio) * (HEIGHT - PAD.top - PAD.bottom);
  };
  const path = points.map((p, i) => (
    `${i > 0 && points[i - 1].index === p.index - 1 ? 'L' : 'M'}${x(p.index).toFixed(1)} ${y(p.value).toFixed(1)}`
  )).join(' ');
  return {
    width: WIDTH,
    height: HEIGHT,
    left: PAD.left,
    right: WIDTH - PAD.right,
    labelX: PAD.left - 10,
    labelY: HEIGHT - 8,
    path,
    points: points.map((p) => ({ x: x(p.index), y: y(p.value), label: p.label })),
    ticks: ticks.map((t) => ({ y: y(t), label: t.toLocaleString('en-US') })),
    first: names[0],
    last: names.at(-1),
  };
}

module.exports = { lineChart, niceMax };
