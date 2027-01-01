const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * A circle of radius 1 shared equally between colors. A picture goes on top, so
 * only the rim shows; without a picture, the whole dot does.
 */
export function pieSlices(colors: string[]): SVGPathElement[] {
  const at = (turn: number) => {
    const a = turn * Math.PI * 2 - Math.PI / 2;
    return `${Math.cos(a).toFixed(4)},${Math.sin(a).toFixed(4)}`;
  };
  return colors.map((color, i) => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', `M0,0L${at(i / colors.length)}A1,1 0 0 1 ${at((i + 1) / colors.length)}Z`);
    path.setAttribute('fill', color);
    return path;
  });
}
