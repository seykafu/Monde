/** Text heights include wrapping at the player's chosen size. Coordinates inside the body start at zero. */
export function featuredHeight(name: number, hearts: number, chip: number) {
  return Math.max(64, name + 4 + hearts + (chip ? chip + 2 : 0)) + 3;
}
export function stripHeight(names: number[]) {
  return names.length ? 40 + 2 + Math.max(...names) : 0;
}
export function pageLayout(headerEnd: number, columns: number[], bandHeight: number, cardsHeight: number, footerHeight: number) {
  const footerBottom = 686;
  const panelBottom = footerBottom - footerHeight - 7;
  const panelTop = panelBottom - Math.max(100, cardsHeight + 12);
  const top = headerEnd + 13;
  const viewport = panelTop - 5 - top;
  const bandTop = Math.max(...columns) + 5;
  return { top, viewport, bandTop, panelTop, panelBottom, footerBottom,
    limit: Math.max(0, bandTop + bandHeight - viewport) };
}
