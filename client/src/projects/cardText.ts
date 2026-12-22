export function firstFit(options: readonly string[], width: number, measure: (s: string) => number): string {
  return options.find(option => measure(option) <= width) ?? options.at(-1) ?? '';
}

export function leadOptions(where: string, leads: string, extra: string): string[] {
  return [`${where} · Lead: ${leads}${extra}`, `${where} · ${leads}${extra}`];
}

interface MaterialProgress {
  noun: string;
  have: number;
  need: number;
  carried: number;
}

export function costOptions(cost: number, paid: boolean, materials: readonly MaterialProgress[]): string[] {
  const fund = cost === 0 ? '✓ no Fund cost' : `${paid ? '✓' : '○'} ${cost} coins`;
  const signedFund = paid && cost > 0 ? `${fund}, Pell signed` : fund;
  const materialParts = (carriedSuffix: string) => materials.map(({ noun, have, need, carried }) => {
    const done = have >= need;
    const inBag = !done && carried ? ` (+${carried}${carriedSuffix})` : '';
    return `${done ? '✓' : '○'} ${noun} ${have}/${need}${inBag}`;
  });
  const full = materialParts(' carried');
  const short = materialParts('');
  const options = [
    [signedFund, ...full].join('  ·  '),
    [fund, ...full].join('  ·  '),
    [fund, ...short].join('  ·  '),
    [fund, ...short].join(' · ')
  ];
  if (paid && cost > 0) options.push(short.join(' · '));
  return options.filter((option, i) => option !== options[i - 1]);
}
