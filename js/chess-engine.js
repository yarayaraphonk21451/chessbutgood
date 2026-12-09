(function (root) {
  "use strict";

  const FILES = "abcdefgh";
  const TYPES = ["q", "r", "b", "n"];

  function squareName(square) {
    return FILES[square % 8] + (Math.floor(square / 8) + 1);
  }

  function parseSquare(name) {
    if (typeof name !== "string" || !/^[a-h][1-8]$/.test(name)) return -1;
    return FILES.indexOf(name[0]) + (Number(name[1]) - 1) * 8;
  }

  function opposite(color) { return color === "w" ? "b" : "w"; }

  function initialState() {
    const board = Array(64).fill(null);
    const back = ["r", "n", "b", "q", "k", "b", "n", "r"];
    for (let file = 0; file < 8; file++) {
      board[file] = { color: "w", type: back[file] };
      board[8 + file] = { color: "w", type: "p" };
      board[48 + file] = { color: "b", type: "p" };
      board[56 + file] = { color: "b", type: back[file] };
    }
    return { board, turn: "w", castling: { wK: true, wQ: true, bK: true, bQ: true }, ep: -1, halfmove: 0, fullmove: 1, lastMove: null };
  }

  function copyState(state) {
    return {
      board: state.board.map(piece => piece ? { color: piece.color, type: piece.type } : null),
      turn: state.turn,
      castling: { ...state.castling },
      ep: state.ep,
      halfmove: state.halfmove,
      fullmove: state.fullmove,
      lastMove: state.lastMove ? { ...state.lastMove } : null
    };
  }

  function kingSquare(state, color) {
    return state.board.findIndex(piece => piece && piece.color === color && piece.type === "k");
  }

  function attacked(state, target, byColor) {
    const board = state.board;
    const targetFile = target % 8;
    const targetRank = Math.floor(target / 8);
    const pawnSourceRank = targetRank + (byColor === "w" ? -1 : 1);
    for (const df of [-1, 1]) {
      const file = targetFile + df;
      if (file < 0 || file > 7 || pawnSourceRank < 0 || pawnSourceRank > 7) continue;
      const piece = board[pawnSourceRank * 8 + file];
      if (piece && piece.color === byColor && piece.type === "p") return true;
    }

    const knightOffsets = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
    for (const [df, dr] of knightOffsets) {
      const file = targetFile + df, rank = targetRank + dr;
      if (file < 0 || file > 7 || rank < 0 || rank > 7) continue;
      const piece = board[rank * 8 + file];
      if (piece && piece.color === byColor && piece.type === "n") return true;
    }

    for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      let file = targetFile + df, rank = targetRank + dr, distance = 1;
      while (file >= 0 && file < 8 && rank >= 0 && rank < 8) {
        const piece = board[rank * 8 + file];
        if (piece) {
          if (piece.color === byColor &&
              (piece.type === "q" || (distance === 1 && piece.type === "k") ||
               ((df === 0 || dr === 0) ? piece.type === "r" : piece.type === "b"))) return true;
          break;
        }
        file += df;
        rank += dr;
        distance++;
      }
    }
    return false;
  }

  function inCheck(state, color) {
    const king = kingSquare(state, color);
    return king < 0 || attacked(state, king, opposite(color));
  }

  function pseudoMoves(state, from) {
    const board = state.board;
    const moves = [];
    const start = from == null ? 0 : from;
    const end = from == null ? 63 : from;
    for (let square = start; square <= end; square++) {
      const piece = board[square];
      if (!piece || piece.color !== state.turn) continue;
      const file = square % 8, rank = Math.floor(square / 8);
      const add = (to, extra = {}) => {
        const target = board[to];
        if (target && (target.color === piece.color || target.type === "k")) return;
        moves.push({ from: square, to, ...extra });
      };

      if (piece.type === "p") {
        const step = piece.color === "w" ? 1 : -1;
        const nextRank = rank + step;
        if (nextRank >= 0 && nextRank <= 7) {
          const forward = nextRank * 8 + file;
          if (!board[forward]) {
            if (nextRank === 0 || nextRank === 7) {
              for (const promotion of TYPES) moves.push({ from: square, to: forward, promotion });
            } else {
              add(forward);
              const doubleRank = rank + step * 2;
              const double = doubleRank * 8 + file;
              if (rank === (piece.color === "w" ? 1 : 6) && !board[double]) add(double, { doublePawn: true });
            }
          }
          for (const df of [-1, 1]) {
            const targetFile = file + df;
            if (targetFile < 0 || targetFile > 7) continue;
            const to = nextRank * 8 + targetFile;
            if (board[to] && board[to].color !== piece.color && board[to].type !== "k") {
              if (nextRank === 0 || nextRank === 7) {
                for (const promotion of TYPES) moves.push({ from: square, to, promotion });
              } else add(to);
            } else if (to === state.ep && board[to + (piece.color === "w" ? -8 : 8)] &&
                       board[to + (piece.color === "w" ? -8 : 8)].color !== piece.color &&
                       board[to + (piece.color === "w" ? -8 : 8)].type === "p") {
              moves.push({ from: square, to, enPassant: true });
            }
          }
        }
      } else if (piece.type === "n") {
        for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {
          const f = file + df, r = rank + dr;
          if (f >= 0 && f < 8 && r >= 0 && r < 8) add(r * 8 + f);
        }
      } else if (piece.type === "k") {
        for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
          if (!df && !dr) continue;
          const f = file + df, r = rank + dr;
          if (f >= 0 && f < 8 && r >= 0 && r < 8) add(r * 8 + f);
        }
        const home = piece.color === "w" ? 4 : 60;
        const enemy = opposite(piece.color);
        if (square === home && !inCheck(state, piece.color)) {
          const kingSide = piece.color + "K";
          const queenSide = piece.color + "Q";
          if (state.castling[kingSide] && board[home + 1] === null && board[home + 2] === null &&
              board[home + 3] && board[home + 3].color === piece.color && board[home + 3].type === "r" &&
              !attacked(state, home + 1, enemy) && !attacked(state, home + 2, enemy)) {
            moves.push({ from: square, to: home + 2, castle: "K" });
          }
          if (state.castling[queenSide] && board[home - 1] === null && board[home - 2] === null && board[home - 3] === null &&
              board[home - 4] && board[home - 4].color === piece.color && board[home - 4].type === "r" &&
              !attacked(state, home - 1, enemy) && !attacked(state, home - 2, enemy)) {
            moves.push({ from: square, to: home - 2, castle: "Q" });
          }
        }
      } else {
        const directions = piece.type === "b"
          ? [[1, 1], [1, -1], [-1, 1], [-1, -1]]
          : piece.type === "r"
            ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
            : [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [df, dr] of directions) {
          let f = file + df, r = rank + dr;
          while (f >= 0 && f < 8 && r >= 0 && r < 8) {
            const to = r * 8 + f;
            if (board[to]) {
              if (board[to].color !== piece.color && board[to].type !== "k") add(to);
              break;
            }
            add(to);
            f += df;
            r += dr;
          }
        }
      }
    }
    return moves;
  }

  function applyMove(state, move) {
    const board = state.board;
    const piece = board[move.from];
    if (!piece) return state;
    const captured = move.enPassant ? board[move.to + (piece.color === "w" ? -8 : 8)] : board[move.to];

    if (piece.type === "k") {
      state.castling[piece.color + "K"] = false;
      state.castling[piece.color + "Q"] = false;
    }
    if (piece.type === "r") {
      if (move.from === 0) state.castling.wQ = false;
      if (move.from === 7) state.castling.wK = false;
      if (move.from === 56) state.castling.bQ = false;
      if (move.from === 63) state.castling.bK = false;
    }
    if (captured && captured.type === "r") {
      if (move.to === 0) state.castling.wQ = false;
      if (move.to === 7) state.castling.wK = false;
      if (move.to === 56) state.castling.bQ = false;
      if (move.to === 63) state.castling.bK = false;
    }

    board[move.from] = null;
    if (move.enPassant) board[move.to + (piece.color === "w" ? -8 : 8)] = null;
    board[move.to] = { color: piece.color, type: move.promotion || piece.type };

    if (move.castle) {
      const rankStart = piece.color === "w" ? 0 : 7;
      const rookFrom = rankStart * 8 + (move.castle === "K" ? 7 : 0);
      const rookTo = rankStart * 8 + (move.castle === "K" ? 5 : 3);
      board[rookTo] = board[rookFrom];
      board[rookFrom] = null;
    }

    state.ep = move.doublePawn ? (move.from + move.to) / 2 : -1;
    state.halfmove = piece.type === "p" || captured ? 0 : state.halfmove + 1;
    if (piece.color === "b") state.fullmove++;
    state.lastMove = { from: move.from, to: move.to };
    state.turn = opposite(state.turn);
    return state;
  }

  function legalMoves(state, from) {
    const candidates = pseudoMoves(state, from);
    return candidates.filter(move => {
      const next = copyState(state);
      const testMove = { ...move, promotion: move.promotion || (next.board[move.from].type === "p" ? "q" : undefined) };
      applyMove(next, testMove);
      return !inCheck(next, state.turn);
    });
  }

  function positionKey(state) {
    const pieces = state.board.map(piece => piece ? piece.color + piece.type : "--").join("");
    const rights = ["wK", "wQ", "bK", "bQ"].filter(key => state.castling[key]).join("");
    return pieces + "|" + state.turn + "|" + (rights || "-") + "|" + (state.ep < 0 ? "-" : state.ep);
  }

  function toFEN(state) {
    const ranks = [];
    for (let rank = 7; rank >= 0; rank--) {
      let row = "", empty = 0;
      for (let file = 0; file < 8; file++) {
        const piece = state.board[rank * 8 + file];
        if (!piece) empty++;
        else {
          if (empty) row += empty;
          empty = 0;
          row += piece.color === "w" ? piece.type.toUpperCase() : piece.type;
        }
      }
      if (empty) row += empty;
      ranks.push(row);
    }
    const castling = [state.castling.wK && "K", state.castling.wQ && "Q", state.castling.bK && "k", state.castling.bQ && "q"].filter(Boolean).join("") || "-";
    return ranks.join("/") + " " + state.turn + " " + castling + " " + (state.ep < 0 ? "-" : squareName(state.ep)) + " " + state.halfmove + " " + state.fullmove;
  }

  function insufficientMaterial(state) {
    const pieces = state.board.filter(Boolean).filter(piece => piece.type !== "k");
    if (pieces.some(piece => piece.type === "p" || piece.type === "r" || piece.type === "q")) return false;
    if (pieces.length <= 1) return true;
    if (pieces.every(piece => piece.type === "b")) {
      const bishopSquares = state.board.map((piece, index) => piece && piece.type === "b" ? index : -1).filter(index => index >= 0);
      const colors = new Set(bishopSquares.map(index => (index % 8 + Math.floor(index / 8)) % 2));
      return colors.size === 1;
    }
    return false;
  }

  function status(state, repetitionCount) {
    const moves = legalMoves(state);
    const checked = inCheck(state, state.turn);
    if (moves.length === 0) {
      return checked
        ? { over: true, result: state.turn === "w" ? "Black wins by checkmate" : "White wins by checkmate", reason: "checkmate", check: true }
        : { over: true, result: "Draw by stalemate", reason: "stalemate", check: false };
    }
    if (insufficientMaterial(state)) return { over: true, result: "Draw by insufficient material", reason: "insufficient", check: checked };
    if (state.halfmove >= 100) return { over: true, result: "Draw by the 50-move rule", reason: "fifty-move", check: checked };
    if (repetitionCount >= 3) return { over: true, result: "Draw by threefold repetition", reason: "repetition", check: checked };
    return { over: false, check: checked, turn: state.turn };
  }

  class Game {
    constructor() { this.reset(); }

    reset() {
      this.state = initialState();
      this.history = [];
      this.repetitions = new Map([[positionKey(this.state), 1]]);
    }

    legalMoves(from) { return legalMoves(this.state, from); }

    play(from, to, promotion) {
      if (this.getStatus().over) return false;
      // Validate against the complete legal-move list so a stale UI selection or
      // malformed caller cannot move a piece that leaves its own king in check.
      const candidates = legalMoves(this.state).filter(move => move.from === from && move.to === to);
      if (!candidates.length) return false;
      const requiresPromotion = candidates.some(move => move.promotion);
      const selectedPromotion = promotion || (requiresPromotion ? "q" : undefined);
      const move = candidates.find(candidate => candidate.promotion === selectedPromotion) || candidates.find(candidate => !candidate.promotion);
      if (!move || (requiresPromotion && !["q", "r", "b", "n"].includes(selectedPromotion))) return false;
      this.history.push({ state: copyState(this.state), repetitions: new Map(this.repetitions) });
      applyMove(this.state, { ...move, promotion: selectedPromotion || move.promotion });
      const key = positionKey(this.state);
      this.repetitions.set(key, (this.repetitions.get(key) || 0) + 1);
      return true;
    }

    undo(count = 1) {
      let undone = false;
      while (count-- > 0 && this.history.length) {
        const previous = this.history.pop();
        this.state = previous.state;
        this.repetitions = previous.repetitions;
        undone = true;
      }
      return undone;
    }

    getStatus() { return status(this.state, this.repetitions.get(positionKey(this.state)) || 1); }
    cloneState() { return copyState(this.state); }
    get moveCount() { return this.history.length; }
  }

  root.ChessEngine = { Game, initialState, copyState, legalMoves, applyMove, inCheck, attacked, kingSquare, status, positionKey, toFEN, squareName, parseSquare, opposite };
})(window);
