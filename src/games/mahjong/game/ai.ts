import { getAnKongOptions, getBuKongOptions, isWinningHand, tileKey } from './tiles';
import type { MahjongAction, MahjongPlayerState, MahjongState, PendingClaimOffer, TileDef } from './types';

function tileKeepScore(tile: TileDef, hand: TileDef[]): number {
  const same = hand.filter((t) => t.key === tile.key).length;
  let score = same * 12;

  if (tile.suit === 'dots' || tile.suit === 'bamboo' || tile.suit === 'chars') {
    const r = tile.rank;
    // Central tiles form sequences more easily
    score += r >= 3 && r <= 7 ? 3 : r === 2 || r === 8 ? 1.5 : 0;
    const keys = new Set(hand.map((t) => t.key));
    if (keys.has(tileKey(tile.suit, r - 1))) score += 5;
    if (keys.has(tileKey(tile.suit, r + 1))) score += 5;
    if (keys.has(tileKey(tile.suit, r - 2))) score += 2.2;
    if (keys.has(tileKey(tile.suit, r + 2))) score += 2.2;
  } else {
    // Winds / dragons are only useful in pairs/triplets
    if (same === 1) score -= 5;
  }
  return score;
}

export function chooseMahjongBotPlay(state: MahjongState, player: MahjongPlayerState): MahjongAction {
  // Always claim self-draw win!
  if (isWinningHand(player.hand, player.melds)) {
    return { type: 'SELF_HU', playerId: player.id };
  }

  // Concealed / Added Kong on normal & hard
  if (player.botDifficulty !== 'easy') {
    const an = getAnKongOptions(player.hand);
    if (an.length > 0 && state.wall.length > 4) {
      return { type: 'AN_KONG', playerId: player.id, tileKey: an[0] };
    }
    const bu = getBuKongOptions(player.hand, player.melds);
    if (bu.length > 0 && state.wall.length > 4) {
      return { type: 'BU_KONG', playerId: player.id, tileId: bu[0].id };
    }
  }

  // Discard weakest tile
  const scored = player.hand.map((tile) => ({
    tile,
    keep: tileKeepScore(tile, player.hand),
  }));
  scored.sort((a, b) => a.keep - b.keep);

  if (player.botDifficulty === 'easy') {
    const k = Math.min(scored.length, 4);
    const pick = scored[Math.floor(Math.random() * k)].tile;
    return { type: 'DISCARD', playerId: player.id, tileId: pick.id };
  }

  return { type: 'DISCARD', playerId: player.id, tileId: scored[0].tile.id };
}

export function chooseMahjongBotClaim(
  _state: MahjongState,
  player: MahjongPlayerState,
  offer: PendingClaimOffer,
): MahjongAction {
  if (offer.canHu) {
    return { type: 'CLAIM_RESPONSE', playerId: player.id, choice: 'hu' };
  }
  if (player.botDifficulty === 'easy') {
    if (offer.canPung && Math.random() < 0.45) {
      return { type: 'CLAIM_RESPONSE', playerId: player.id, choice: 'pung' };
    }
    return { type: 'CLAIM_RESPONSE', playerId: player.id, choice: 'pass' };
  }
  if (offer.canKong) {
    return { type: 'CLAIM_RESPONSE', playerId: player.id, choice: 'kong' };
  }
  if (offer.canPung) {
    return { type: 'CLAIM_RESPONSE', playerId: player.id, choice: 'pung' };
  }
  if (offer.chowOptions.length > 0 && Math.random() < (player.botDifficulty === 'hard' ? 0.55 : 0.4)) {
    return {
      type: 'CLAIM_RESPONSE',
      playerId: player.id,
      choice: 'chow',
      chowKeys: offer.chowOptions[0],
    };
  }
  return { type: 'CLAIM_RESPONSE', playerId: player.id, choice: 'pass' };
}
