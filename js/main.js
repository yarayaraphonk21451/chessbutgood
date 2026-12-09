(function () {
  "use strict";

  const game = new ChessEngine.Game();
  const ui = new ChessUI.UI(game);
  const modeSelect = document.getElementById("game-mode");
  const botSettings = document.getElementById("bot-settings");
  const eloSlider = document.getElementById("elo-slider");
  const eloOutput = document.getElementById("elo-output");
  const sideSelect = document.getElementById("player-side");
  const newGameButton = document.getElementById("new-game");
  const undoButton = document.getElementById("undo-move");
  const whiteCaptures = document.getElementById("white-captures");
  const blackCaptures = document.getElementById("black-captures");

  let mode = "local";
  let playerColor = "w";
  let botBusy = false;
  let botTimer = null;

  function updateControls() {
    mode = modeSelect.value;
    botSettings.hidden = mode !== "bot";
    playerColor = sideSelect.value;
    updateUndoButton();
  }

  function updateUndoButton() {
    undoButton.disabled = game.moveCount === 0 || botBusy;
  }

  function updateCaptureCounts() {
    const remaining = { w: 0, b: 0 };
    for (const piece of game.state.board) {
      if (piece && piece.type !== "k") remaining[piece.color]++;
    }
    whiteCaptures.textContent = String(15 - remaining.b);
    blackCaptures.textContent = String(15 - remaining.w);
  }

  function updateView() {
    const status = game.getStatus();
    // Keep the side whose turn it is at the bottom of the board.
    ui.flipped = game.state.turn === "b";
    ui.render(status);
    updateCaptureCounts();
    updateUndoButton();
    if (mode === "bot" && !status.over && game.state.turn !== playerColor && !botBusy) {
      scheduleBotMove();
    }
  }

  function commitMove(from, to, promotion) {
    if (botBusy || game.getStatus().over) return;
    if (!game.play(from, to, promotion)) {
      updateView();
      return;
    }
    ui.clearSelection();
    updateView();
  }

  function scheduleBotMove() {
    botBusy = true;
    updateUndoButton();
    ui.caption.textContent = "The bot is thinking…";
    botTimer = window.setTimeout(() => {
      botTimer = null;
      const status = game.getStatus();
      if (mode !== "bot" || status.over || game.state.turn === playerColor) {
        botBusy = false;
        updateView();
        return;
      }
      const move = ChessBot.chooseMove(game.cloneState(), Number(eloSlider.value));
      if (move) game.play(move.from, move.to, move.promotion);
      botBusy = false;
      updateView();
    }, 140);
  }

  function startNewGame() {
    if (botTimer !== null) {
      window.clearTimeout(botTimer);
      botTimer = null;
    }
    botBusy = false;
    game.reset();
    ui.clearSelection();
    updateControls();
    updateView();
  }

  function undoMove() {
    if (botBusy || !game.moveCount) return;
    if (mode === "bot") {
      const count = game.state.turn === playerColor ? 2 : 1;
      game.undo(Math.min(count, game.moveCount));
    } else {
      game.undo(1);
    }
    ui.clearSelection();
    updateView();
  }

  ui.onMove = commitMove;
  modeSelect.addEventListener("change", startNewGame);
  sideSelect.addEventListener("change", startNewGame);
  eloSlider.addEventListener("input", () => {
    eloOutput.value = "Bot Elo: " + eloSlider.value;
    eloOutput.textContent = "Bot Elo: " + eloSlider.value;
  });
  newGameButton.addEventListener("click", startNewGame);
  undoButton.addEventListener("click", undoMove);

  eloOutput.value = "Bot Elo: " + eloSlider.value;
  eloOutput.textContent = "Bot Elo: " + eloSlider.value;
  updateControls();
  updateView();
})();
