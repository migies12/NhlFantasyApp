/** Pure playoff bracket shape: seeds per first-round slot, byes, and how winners pair up. */

/** First-round slots as [higher seed, lower seed | null for a bye]. Adjacent slots meet in the next round. */
export function firstRoundSlots(teams: number): [number, number | null][] {
  switch (teams) {
    case 2:
      return [[1, 2]];
    case 4:
      return [[1, 4], [2, 3]];
    case 6:
      return [[1, null], [4, 5], [2, null], [3, 6]];
    case 8:
      return [[1, 8], [4, 5], [2, 7], [3, 6]];
    default:
      return [];
  }
}

export const roundCount = (teams: number) => (teams <= 1 ? 0 : Math.ceil(Math.log2(teams)));

export const slotName = (round: number, index: number) => `R${round}-${index}`;
export const thirdPlaceSlot = (round: number) => `R${round}-3RD`;

export interface SlotResult {
  /** seeds; null = bye or not decided yet */
  high: number | null;
  low: number | null;
  winner: number | null;
}

/**
 * Winner of a slot from total points (summed over the round's weeks); the better (lower) seed wins a tie.
 * A bye advances the seed that has it.
 */
export function slotWinner(high: number, low: number | null, highPoints: number, lowPoints: number): number {
  if (low === null) return high;
  if (lowPoints > highPoints) return low;
  return highPoints > lowPoints ? high : Math.min(high, low);
}

/** Pairs a round's winners for the next round: slot 2i vs slot 2i+1, better seed listed first. */
export function nextRoundPairs(winners: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < winners.length; i += 2) {
    const a = winners[i]!, b = winners[i + 1]!;
    out.push(a < b ? [a, b] : [b, a]);
  }
  return out;
}
