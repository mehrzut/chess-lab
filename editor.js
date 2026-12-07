/* The position editor: set up any position, possible in a real game or not, and play it
   against Stockfish. Pick a piece and tap squares to put it there (tap it again to take it
   off), or pick Move and tap a piece and then a square. Only what the engine itself needs is
   checked: one king each, no pawns on the first or last rank, at most 32 pieces, and the side
   that is not to move cannot be in check (its king could simply be taken). */

const ED_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ED_NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
/* castling right -> the king's and the rook's home squares */
const ED_CASTLE = { K: ['K', 'e1', 'R', 'h1'], Q: ['K', 'e1', 'R', 'a1'], k: ['k', 'e8', 'r', 'h8'], q: ['k', 'e8', 'r', 'a8'] };
const ed = { cells: {}, turn: 'w', castle: new Set(), flip: false, tool: 'move', sel: null, onUse: null };

function edLoad(fen) {
  const f = (fen || ED_START).trim().split(/\s+/);
  ed.cells = {}; fenCells(f[0]).forEach((c) => { if (c.p) ed.cells[c.sq] = c.p; });
  ed.turn = f[1] === 'b' ? 'b' : 'w';
  ed.castle = new Set((f[2] || '').replace(/[^KQkq]/g, '').split(''));
  ed.sel = null;
}
const edCanCastle = (k) => { const [K, ks, R, rs] = ED_CASTLE[k]; return ed.cells[ks] === K && ed.cells[rs] === R; };
function edPlacement() {
  const rows = [];
  for (let r = 8; r >= 1; r--) {
    let row = '', gap = 0;
    for (const f of FILES) { const p = ed.cells[f + r]; if (p) { row += (gap || '') + p; gap = 0; } else gap++; }
    rows.push(row + (gap || ''));
  }
  return rows.join('/');
}
function edFen() {
  const c = ['K', 'Q', 'k', 'q'].filter((k) => ed.castle.has(k) && edCanCastle(k)).join('');
  return `${edPlacement()} ${ed.turn} ${c || '-'} - 0 1`;
}
/* what stops this position from being played, in plain words; empty when it can be played */
function edProblems(fen) {
  const cells = fenCells(fen).filter((c) => c.p); const n = (p) => cells.filter((c) => c.p === p).length;
  const out = [];
  for (const [k, side] of [['K', 'White'], ['k', 'Black']]) {
    if (!n(k)) out.push(`${side} needs a king.`); else if (n(k) > 1) out.push(`${side} can only have one king.`);
  }
  if (cells.some((c) => /p/i.test(c.p) && /[18]/.test(c.sq[1]))) out.push('Pawns cannot stand on the first or last rank.');
  if (cells.length > 32) out.push(`Stockfish can play with up to 32 pieces, and this has ${cells.length}.`);
  if (out.length) return out;
  const turn = fen.split(' ')[1]; const mover = turn === 'w' ? 'White' : 'Black'; const other = turn === 'w' ? 'Black' : 'White';
  const flipped = new Chess(); if (!flipped.load(fen.replace(/ [wb] /, turn === 'w' ? ' b ' : ' w '))) return ['This is not a position chess can read.'];
  if (flipped.in_check()) return [`${other} is in check, but it is ${mover}'s turn, so ${mover} could take the king. Change who is to move, or move a piece.`];
  const ch = new Chess(fen);
  if (ch.in_checkmate()) return [`${mover} is already checkmated. Change who is to move, or move a piece.`];
  if (ch.in_stalemate()) return [`${mover} has no legal move (stalemate).`];
  if (ch.insufficient_material()) return ['Neither side has enough pieces left to checkmate.'];
  return [];
}
const edPieceLabel = (p) => `${p === p.toUpperCase() ? 'White' : 'Black'} ${ED_NAMES[p.toLowerCase()]}`;

function edRender() {
  const fen = edFen();
  $('#edBox .board').innerHTML = boardHtml(edPlacement() + ' w - - 0 1', { flip: ed.flip, sel: ed.sel });
  $('#edPalette').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === ed.tool)));
  $('#edTurn').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === ed.turn));
  $('#edCastle').querySelectorAll('input').forEach((i) => { const ok = edCanCastle(i.value); i.disabled = !ok; i.checked = ok && ed.castle.has(i.value); });
  const fi = $('#edFen'); if (document.activeElement !== fi) { fi.value = fen; fi.removeAttribute('aria-invalid'); }
  const bad = edProblems(fen); const msg = $('#edMsg');
  const count = Object.keys(ed.cells).length;
  msg.className = 'edMsg small ' + (bad.length ? 'bad' : 'ok');
  msg.textContent = bad.length ? bad.join(' ') : `Ready: ${count} pieces, ${ed.turn === 'w' ? 'White' : 'Black'} to move.`;
  $('#edUse').disabled = bad.length > 0;
}
function openEditor(fen, onUse) {
  edLoad(fen); ed.onUse = onUse; ed.tool = 'move';
  const d = $('#edDlg'); if (!d.open) d.showModal();
  edRender();
}

(function setupEditor() {
  const tools = [['move', 'Move pieces', `${icon('flip')}<span>Move</span>`], ...'KQRBNP'.split('').map((p) => [p, edPieceLabel(p), pieceImg(p)]),
    ['erase', 'Remove pieces', `${icon('x')}<span>Erase</span>`], ...'kqrbnp'.split('').map((p) => [p, edPieceLabel(p), pieceImg(p)])];
  $('#edPalette').innerHTML = tools.map(([t, label, inner]) => `<button type="button" data-tool="${t}" aria-label="${label}" title="${label}" aria-pressed="false" class="${t.length > 1 ? 'edTool' : 'edPiece'}">${inner}</button>`).join('');
  $('#edPalette').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (!b) return; ed.tool = b.dataset.tool; ed.sel = null; edRender(); });
  $('#edBox').addEventListener('click', (e) => {
    const s = e.target.closest('[data-sq]'); if (!s) return; const sq = s.dataset.sq;
    if (ed.tool === 'move') {
      if (ed.sel && ed.sel !== sq) { ed.cells[sq] = ed.cells[ed.sel]; delete ed.cells[ed.sel]; ed.sel = null; }
      else ed.sel = ed.sel === sq || !ed.cells[sq] ? null : sq;
    } else if (ed.tool === 'erase' || ed.cells[sq] === ed.tool) delete ed.cells[sq];
    else ed.cells[sq] = ed.tool;
    edRender();
  });
  // right-click takes a piece off, whatever is picked
  $('#edBox').addEventListener('contextmenu', (e) => { const s = e.target.closest('[data-sq]'); if (!s) return; e.preventDefault(); delete ed.cells[s.dataset.sq]; ed.sel = null; edRender(); });
  $('#edTurn').addEventListener('click', (e) => { if (!e.target.dataset.v) return; ed.turn = e.target.dataset.v; edRender(); });
  $('#edCastle').addEventListener('change', (e) => { if (e.target.checked) ed.castle.add(e.target.value); else ed.castle.delete(e.target.value); edRender(); });
  $('#edDlg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ed]'); if (!b) return;
    if (b.dataset.ed === 'start') edLoad(ED_START);
    else if (b.dataset.ed === 'clear') { ed.cells = { e1: 'K', e8: 'k' }; ed.castle = new Set(); ed.sel = null; }
    else if (b.dataset.ed === 'flip') ed.flip = !ed.flip;
    edRender();
  });
  // a pasted FEN loads as soon as it can be read; the fields it leaves out get defaults
  $('#edFen').addEventListener('input', () => {
    const fi = $('#edFen'); const t = fi.value.trim(); const place = t.split(/\s+/)[0] || '';
    const ok = /^([1-8pnbrqkPNBRQK]+\/){7}[1-8pnbrqkPNBRQK]+$/.test(place) && place.split('/').every((row) => [...row].reduce((a, c) => a + (/\d/.test(c) ? +c : 1), 0) === 8);
    fi.setAttribute('aria-invalid', String(!ok)); if (!ok) return;
    edLoad(t); edRender();
  });
  $('#edFen').addEventListener('blur', edRender);
  $('#edUse').addEventListener('click', () => {
    const fen = edFen(); if (edProblems(fen).length) return;
    $('#edDlg').close(); if (ed.onUse) ed.onUse(fen);
  });
})();
