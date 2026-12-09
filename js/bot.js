(function (root) {
  "use strict";

  const E = root.ChessEngine;
  const VALUES = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };

  function pieceSquare(piece, square, endgame) {
    const file = square % 8;
    const rank = Math.floor(square / 8);
    const relativeRank = piece.color === "w" ? rank : 7 - rank;
    const center = 3.5 - (Math.abs(file - 3.5) + Math.abs(rank - 3.5)) / 2;
    switch (piece.type) {
      case "p": return relativeRank * 7 + center * 2;
      case "n": return center * 11;
      case "b": return center * 5 + relativeRank * 2;
      case "r": return relativeRank * 1.5;
      case "q": return center * 2;
      case "k": return endgame ? center * 9 : -center * 5 - relativeRank * 2;
      default: return 0;
    }
  }

  function evaluate(state, perspective) {
    let score = 0;
    let nonKingMaterial = 0;
    for (const piece of state.board) if (piece && piece.type !== "k") nonKingMaterial += VALUES[piece.type];
    const endgame = nonKingMaterial <= 2500;
    for (let square = 0; square < 64; square++) {
      const piece = state.board[square];
      if (!piece) continue;
      const value = VALUES[piece.type] + pieceSquare(piece, square, endgame);
      score += piece.color === perspective ? value : -value;
    }
    return score;
  }

  function moveOrder(state, moves) {
    return moves.sort((a, b) => moveScore(state, b) - moveScore(state, a));
  }

  function moveScore(state, move) {
    const mover = state.board[move.from];
    const target = state.board[move.to] || (move.enPassant ? { type: "p" } : null);
    let score = target ? 10 * VALUES[target.type] - VALUES[mover.type] : 0;
    if (move.promotion) score += VALUES[move.promotion];
    if (move.castle) score += 40;
    return score;
  }

  function terminalScore(state, ply) {
    const result = E.status(state, 1);
    if (!result.over) return null;
    if (result.reason === "checkmate") return state.turn === "w" ? -30000 + ply : 30000 - ply;
    return 0;
  }

  function search(state, depth, alpha, beta, perspective, ply) {
    const terminal = terminalScore(state, ply);
    if (terminal !== null) return terminal;
    if (depth <= 0) return evaluate(state, perspective);

    let moves = moveOrder(state, E.legalMoves(state));
    if (moves.length === 0) return evaluate(state, perspective);
    const maximizing = state.turn === perspective;
    let best = maximizing ? -Infinity : Infinity;

    for (const move of moves) {
      const next = E.copyState(state);
      E.applyMove(next, move);
      const value = search(next, depth - 1, alpha, beta, perspective, ply + 1);
      if (maximizing) {
        best = Math.max(best, value);
        alpha = Math.max(alpha, best);
      } else {
        best = Math.min(best, value);
        beta = Math.min(beta, best);
      }
      if (beta <= alpha) break;
    }
    return best;
  }

  function chooseMove(state, elo) {
    const moves = E.legalMoves(state);
    if (!moves.length) return null;
    const rating = Math.max(100, Math.min(2000, Number(elo) || 1200));

    if (rating <= 400) {
      if (Math.random() < 0.78) return moves[Math.floor(Math.random() * moves.length)];
      const candidates = moveOrder(state, moves).slice(0, Math.max(2, Math.ceil(moves.length * .35)));
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    let depth;
    if (rating <= 700) depth = 1;
    else if (rating <= 1000) depth = 2;
    else if (rating <= 1300) depth = 2;
    else if (rating <= 1500) depth = 3;
    else if (rating <= 1800) depth = 3;
    else depth = 4;

    const ordered = moveOrder(state, moves);
    const perspective = state.turn;
    let scored = ordered.map(move => {
      const next = E.copyState(state);
      E.applyMove(next, move);
      let value = search(next, depth - 1, -Infinity, Infinity, perspective, 1);
      if (perspective === "b") value = -value;
      return { move, value };
    }).sort((a, b) => b.value - a.value);

    const noise = rating <= 900 ? 190 : rating <= 1400 ? 75 : rating <= 1800 ? 24 : 5;
    scored = scored.map(entry => ({ ...entry, adjusted: entry.value + (Math.random() - .5) * noise }));
    scored.sort((a, b) => b.adjusted - a.adjusted);

    const choiceBand = rating <= 900 ? 4 : rating <= 1400 ? 3 : rating <= 1800 ? 2 : 1;
    const candidates = scored.slice(0, Math.min(choiceBand, scored.length));
    return candidates[Math.floor(Math.random() * candidates.length)].move;
  }

  root.ChessBot = { chooseMove, evaluate };
})(window);
