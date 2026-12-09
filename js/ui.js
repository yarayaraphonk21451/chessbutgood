(function (root) {
  "use strict";

  const PIECES = {
    k: '<path d="M50 8v17M41 16h18"/><path d="M30 43c0-11 9-17 20-17s20 6 20 17l-4 12H34z"/><path d="M29 56h42l7 12H22zM20 70h60v9H20z"/>',
    q: '<circle cx="23" cy="27" r="5"/><circle cx="39" cy="18" r="5"/><circle cx="61" cy="18" r="5"/><circle cx="77" cy="27" r="5"/><path d="M23 32l7 23h40l7-23-16 13-10-24-10 24zM30 58h40l7 11H23zM21 71h58v8H21z"/>',
    r: '<path d="M25 21h12v10h8V21h10v10h8V21h12v23l-5 12H30l-5-12z"/><path d="M31 58h38l7 11H24zM21 71h58v8H21z"/>',
    b: '<path d="M50 17c-9 7-14 15-14 23 0 7 5 12 14 12s14-5 14-12c0-8-5-16-14-23z"/><path d="M45 25l10 15M33 53h34l7 14H26zM21 69h58v10H21z"/>',
    n: '<path d="M29 70c2-13 9-23 23-31l-9-8c8-9 18-13 31-10l-7 12c12 6 17 17 14 31l-3 6z"/><path d="M30 70h52v9H25z"/><circle cx="63" cy="37" r="2.5" class="eye"/>',
    p: '<path d="M50 18c-9 0-15 7-15 15 0 7 4 12 10 14-9 5-15 13-16 24h42c-1-11-7-19-16-24 6-2 10-7 10-14 0-8-6-15-15-15z"/><path d="M23 72h54v8H23z"/>'
  };

  function pieceSvg(piece) {
    const white = piece.color === "w";
    const fill = white ? "#fbfbf6" : "#303832";
    const stroke = white ? "#68756a" : "#171d19";
    return '<svg class="piece ' + (white ? "piece-white" : "piece-black") +
      '" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      '<g fill="' + fill + '" stroke="' + stroke + '" stroke-width="3.3" stroke-linejoin="round" stroke-linecap="round">' +
      PIECES[piece.type] + '</g><circle class="eye" cx="63" cy="37" r="2.5" fill="' + stroke + '" stroke="none"/></svg>';
  }

  class UI {
    constructor(engine) {
      this.engine = engine;
      this.board = document.getElementById("chessboard");
      this.statusText = document.getElementById("status-text");
      this.statusBanner = document.getElementById("status-banner");
      this.caption = document.getElementById("board-caption");
      this.dialog = document.getElementById("promotion-dialog");
      this.choices = document.getElementById("promotion-choices");
      this.selected = null;
      this.legal = [];
      this.flipped = false;
      this.onMove = null;
      this.onPromotion = null;
    }

    setOrientation(color) {
      this.flipped = color === "b";
      this.render();
    }

    clearSelection() {
      this.selected = null;
      this.legal = [];
      this.render();
    }

    select(square) {
      const piece = this.engine.state.board[square];
      if (!piece || piece.color !== this.engine.state.turn) {
        this.clearSelection();
        return;
      }
      this.selected = square;
      this.legal = this.engine.legalMoves(square);
      this.render();
    }

    render(status) {
      if (!this.board) return;
      const state = this.engine.state;
      const gameStatus = status || this.engine.getStatus();
      const checkKing = gameStatus.check ? this.engine.state.board.findIndex(
        piece => piece && piece.type === "k" && piece.color === state.turn
      ) : -1;
      const last = state.lastMove;
      const cells = [];

      for (let displayRow = 0; displayRow < 8; displayRow++) {
        for (let displayFile = 0; displayFile < 8; displayFile++) {
          const file = this.flipped ? 7 - displayFile : displayFile;
          const rank = this.flipped ? displayRow : 7 - displayRow;
          const square = rank * 8 + file;
          const piece = state.board[square];
          const isLight = (file + rank) % 2 === 0;
          const destinations = this.legal.filter(move => move.to === square);
          const classes = ["square", isLight ? "light" : "dark"];
          if (last && (last.from === square || last.to === square)) classes.push("last-move");
          if (this.selected === square) classes.push("selected");
          if (checkKing === square) classes.push("in-check");
          if (destinations.length) classes.push(piece ? "legal-capture" : "legal-empty");

          const button = document.createElement("button");
          button.type = "button";
          button.className = classes.join(" ");
          button.dataset.square = String(square);
          button.setAttribute("role", "gridcell");
          button.setAttribute("aria-label", squareNameLabel(square, piece));
          button.innerHTML = (piece ? pieceSvg(piece) : "") +
            (displayFile === 0 ? '<span class="coordinate rank">' + (rank + 1) + "</span>" : "") +
            (displayRow === 7 ? '<span class="coordinate file">' + "abcdefgh"[file] + "</span>" : "");
          button.addEventListener("click", () => this.handleSquare(square));
          cells.push(button);
        }
      }
      this.board.replaceChildren(...cells);

      this.statusBanner.classList.toggle("is-check", Boolean(gameStatus.check && !gameStatus.over));
      this.statusBanner.classList.toggle("is-over", Boolean(gameStatus.over));
      if (gameStatus.over) {
        this.statusText.textContent = gameStatus.result;
        this.caption.textContent = "Game complete.";
      } else {
        const side = state.turn === "w" ? "White" : "Black";
        this.statusText.textContent = side + (gameStatus.check ? " to move — check" : " to move");
        this.caption.textContent = gameStatus.check
          ? side + " is in check."
          : (this.selected !== null ? "Choose a highlighted square." : "Make a move when you’re ready.");
      }
    }

    handleSquare(square) {
      if (this.selected !== null) {
        const candidateMoves = this.legal.filter(move => move.to === square);
        if (candidateMoves.length) {
          if (candidateMoves.some(move => move.promotion)) {
            this.showPromotion(this.engine.state.turn, type => {
              this.dialog.hidden = true;
              this.onMove(this.selected, square, type);
              this.clearSelection();
            });
          } else {
            const from = this.selected;
            this.clearSelection();
            this.onMove(from, square);
          }
          return;
        }
      }
      this.select(square);
    }

    showPromotion(color, callback) {
      this.choices.replaceChildren();
      for (const type of ["q", "r", "b", "n"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "promotion-choice";
        button.setAttribute("aria-label", "Promote to " + ({ q: "queen", r: "rook", b: "bishop", n: "knight" }[type]));
        button.innerHTML = pieceSvg({ color, type }) +
          "<span>" + ({ q: "Queen", r: "Rook", b: "Bishop", n: "Knight" }[type]) + "</span>";
        button.addEventListener("click", () => callback(type));
        this.choices.append(button);
      }
      this.dialog.hidden = false;
      this.choices.querySelector("button").focus();
    }
  }

  function squareNameLabel(square, piece) {
    const files = "abcdefgh";
    const name = files[square % 8] + (Math.floor(square / 8) + 1);
    if (!piece) return name;
    const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
    return (piece.color === "w" ? "White " : "Black ") + names[piece.type] + ", " + name;
  }

  root.ChessUI = { UI, pieceSvg };
})(window);
