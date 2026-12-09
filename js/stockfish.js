(function (root) {
  "use strict";

  const BASE = "https://cdn.jsdelivr.net/npm/stockfish@19.0.1/bin/";

  class StockfishEngine {
    constructor() {
      this.worker = new Worker(new URL("js/stockfish-worker.js", document.baseURI));
      this.ready = false;
      this.readyPromise = new Promise((resolve, reject) => {
        this.resolveReady = resolve;
        this.rejectReady = reject;
        this.readyTimer = window.setTimeout(() => reject(new Error("Stockfish did not become ready in time.")), 30000);
      });
      this.pendingMove = null;
      this.worker.onmessage = event => this.handleMessage(String(event.data));
      this.worker.onerror = () => {
        if (!this.ready) this.rejectReady(new Error("Could not load the Stockfish engine."));
        if (this.pendingMove) {
          this.pendingMove.reject(new Error("The Stockfish engine stopped unexpectedly."));
          this.pendingMove = null;
        }
      };
      this.worker.postMessage({ command: "init", script: BASE + "stockfish-19-lite-single.js", wasm: BASE + "stockfish-19-lite-single.wasm" });
    }

    handleMessage(line) {
      if (line === "uciok") {
        this.worker.postMessage("setoption name Hash value 16");
        this.worker.postMessage("isready");
      } else if (line === "readyok" && !this.ready) {
        this.ready = true;
        window.clearTimeout(this.readyTimer);
        this.resolveReady();
      } else if (line.startsWith("bestmove ") && this.pendingMove) {
        const match = line.match(/^bestmove\s+(\S+)/);
        const pending = this.pendingMove;
        this.pendingMove = null;
        pending.resolve(match && match[1] !== "(none)" && match[1] !== "0000" ? match[1] : null);
      } else if (line.startsWith("info string ERROR")) {
        const error = new Error(line);
        if (!this.ready) this.rejectReady(error);
        if (this.pendingMove) {
          this.pendingMove.reject(error);
          this.pendingMove = null;
        }
      }
    }

    async chooseMove(state, elo) {
      await this.readyPromise;
      if (this.pendingMove) throw new Error("Stockfish is already searching.");
      const rating = Math.max(100, Math.min(2000, Number(elo) || 1200));
      if (rating < 1350) {
        this.worker.postMessage("setoption name UCI_LimitStrength value false");
        this.worker.postMessage("setoption name Skill Level value " + Math.round(rating / 100));
      } else {
        this.worker.postMessage("setoption name Skill Level value 20");
        this.worker.postMessage("setoption name UCI_LimitStrength value true");
        this.worker.postMessage("setoption name UCI_Elo value " + rating);
      }
      this.worker.postMessage("position fen " + root.ChessEngine.toFEN(state));
      const movePromise = new Promise((resolve, reject) => {
        this.pendingMove = { resolve, reject };
        window.setTimeout(() => {
          if (this.pendingMove && this.pendingMove.resolve === resolve) {
            this.pendingMove = null;
            this.worker.postMessage("stop");
            reject(new Error("Stockfish took too long to find a move."));
          }
        }, 15000);
      });
      this.worker.postMessage("go movetime 700");
      const uci = await movePromise;
      if (!uci) return null;
      const from = root.ChessEngine.parseSquare(uci.slice(0, 2));
      const to = root.ChessEngine.parseSquare(uci.slice(2, 4));
      if (from < 0 || to < 0) return null;
      return { from, to, promotion: uci[4] || undefined };
    }
  }

  root.StockfishEngine = StockfishEngine;
})(window);
