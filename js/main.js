(function () {
  "use strict";

  const game = new ChessEngine.Game();
  const ui = new ChessUI.UI(game);
  const stockfish = new StockfishEngine();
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
  let botFailed = false;
  let botTimer = null;
  let audioContext = null;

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
    for (const piece of game.state.board) if (piece) remaining[piece.color]++;
    whiteCaptures.textContent = String(16 - remaining.b);
    blackCaptures.textContent = String(16 - remaining.w);
  }

  function playSound(kind) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      audioContext = audioContext || new Audio();
      if (audioContext.state === "suspended") audioContext.resume();
      const now = audioContext.currentTime;
      const notes = kind === "check" ? [740, 990] : kind === "capture" ? [240, 180] : kind === "castle" ? [440, 660] : [520];
      notes.forEach((frequency, index) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = kind === "capture" ? "triangle" : "sine";
        oscillator.frequency.setValueAtTime(frequency, now + index * 0.09);
        gain.gain.setValueAtTime(0.0001, now + index * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.08, now + index * 0.09 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.09 + 0.13);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(now + index * 0.09);
        oscillator.stop(now + index * 0.09 + 0.14);
      });
    } catch (error) {
      // Audio is optional and may be blocked by browser playback policies.
    }
  }

  function announceMove(previousState, move) {
    const piece = previousState.board[move.from];
    const isCapture = Boolean(previousState.board[move.to] || move.enPassant);
    const status = game.getStatus();
    if (status.check) playSound("check");
    else if (isCapture) playSound("capture");
    else if (piece && piece.type === "k" && Math.abs(move.to - move.from) === 2) playSound("castle");
    else playSound("move");
  }

  function updateView() {
    const status = game.getStatus();
    // Rotate after every turn in both local and bot games so the active side is at the bottom.
    ui.flipped = game.state.turn === "b";
    ui.render(status);
    updateCaptureCounts();
    updateUndoButton();
    if (mode === "bot" && !status.over && game.state.turn !== playerColor && !botBusy && !botFailed) {
      scheduleBotMove();
    }
  }

  function commitMove(from, to, promotion) {
    if (botBusy || (mode === "bot" && game.state.turn !== playerColor) || game.getStatus().over) return;
    const previousState = game.cloneState();
    const move = game.legalMoves(from).find(candidate => candidate.to === to && (!candidate.promotion || candidate.promotion === promotion));
    if (!game.play(from, to, promotion)) {
      updateView();
      return;
    }
    announceMove(previousState, move || { from, to });
    ui.clearSelection();
    updateView();
  }

  function fallbackBotMove(state) {
    const legal = ChessEngine.legalMoves(state);
    if (!legal.length) return null;
    try {
      // Keep the built-in fallback responsive even when the strongest setting is selected.
      return ChessBot.chooseMove(state, Math.min(Number(eloSlider.value), 1000)) || legal[0];
    } catch (error) {
      return legal[Math.floor(Math.random() * legal.length)];
    }
  }

  function scheduleBotMove() {
    botBusy = true;
    updateUndoButton();
    ui.caption.textContent = "Stockfish is thinking…";
    botTimer = window.setTimeout(async () => {
      botTimer = null;
      const status = game.getStatus();
      if (mode !== "bot" || status.over || game.state.turn === playerColor) {
        botBusy = false;
        updateView();
        return;
      }
      const before = game.cloneState();
      try {
        let move;
        try {
          move = await stockfish.chooseMove(before, Number(eloSlider.value));
        } catch (error) {
          // Stockfish may fail to load (for example, when its CDN or worker is unavailable).
          // The local engine still provides a legal move, so the game can continue.
          move = fallbackBotMove(before);
        }
        if (!move || !game.play(move.from, move.to, move.promotion)) {
          move = fallbackBotMove(before);
          if (!move || !game.play(move.from, move.to, move.promotion)) {
            throw new Error("No legal bot move is available.");
          }
        }
        announceMove(before, move);
        ui.clearSelection();
      } catch (error) {
        botFailed = true;
        ui.caption.textContent = "The bot could not find a move. Start a new game to try again.";
      } finally {
        botBusy = false;
        updateView();
      }
    }, 120);
  }

  function startNewGame() {
    if (botTimer !== null) {
      window.clearTimeout(botTimer);
      botTimer = null;
    }
    botBusy = false;
    botFailed = false;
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
    botFailed = false;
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
