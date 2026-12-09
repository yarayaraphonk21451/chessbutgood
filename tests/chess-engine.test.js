"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

global.window = global;
require("../js/chess-engine.js");
const { ChessEngine } = global;

function position(turn, pieces) {
  const state = ChessEngine.initialState();
  state.board.fill(null);
  state.turn = turn;
  state.castling = { wK: false, wQ: false, bK: false, bQ: false };
  state.ep = -1;
  for (const [square, color, type] of pieces) state.board[square] = { color, type };
  return state;
}

test("a player in check cannot move a piece that leaves the king exposed", () => {
  const state = position("w", [
    [4, "w", "k"],   // e1
    [1, "w", "n"],   // b1
    [60, "b", "r"],  // e8: checking the king
    [56, "b", "k"]   // a8
  ]);

  assert.equal(ChessEngine.inCheck(state, "w"), true);
  assert.deepEqual(ChessEngine.legalMoves(state, 1), []);
  assert.ok(ChessEngine.legalMoves(state).length > 0, "the checked king still has an evasion");
});

test("the king cannot capture a piece defended by another enemy piece", () => {
  const state = position("w", [
    [4, "w", "k"],   // e1
    [12, "b", "r"],  // e2: checking the king
    [33, "b", "b"],  // b5: defends e2
    [56, "b", "k"]   // a8
  ]);

  assert.equal(ChessEngine.inCheck(state, "w"), true);
  assert.equal(ChessEngine.attacked(state, 12, "b"), true);
  assert.equal(ChessEngine.legalMoves(state).some(move => move.from === 4 && move.to === 12), false);
});
