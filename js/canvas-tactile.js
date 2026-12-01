// js/canvas-tactile.js
const TactileBoard = (() => {
  const canvas = document.getElementById('traceCanvas');
  const ctx = canvas.getContext('2d');
  let drawing = false;
  let strokeCount = 0;
  let currentChar = 'A';

  function renderGuide(char) {
    currentChar = char || 'A';
    strokeCount = 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Garis bantu horizontal tengah & dasar (seperti buku garis anak)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, canvas.height * 0.22);
    ctx.lineTo(canvas.width - 20, canvas.height * 0.22);
    ctx.moveTo(20, canvas.height * 0.78);
    ctx.lineTo(canvas.width - 20, canvas.height * 0.78);
    ctx.stroke();

    // Gambar karakter panduan besar putus-putus
    ctx.font = 'bold 215px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 10]);
    ctx.strokeText(currentChar, canvas.width / 2, canvas.height / 2 + 8);
    ctx.restore();
  }

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height)
    };
  }

  function startDraw(e) {
    drawing = true;
    strokeCount++;
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  }

  function moveDraw(e) {
    if (!drawing) return;
    e.preventDefault();
    const pos = getPos(e);
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#38bdf8';
    ctx.setLineDash([]);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  }

  function endDraw() {
    drawing = false;
  }

  // Event listeners mouse & sentuh
  canvas.addEventListener('mousedown', startDraw);
  canvas.addEventListener('mousemove', moveDraw);
  window.addEventListener('mouseup', endDraw);
  canvas.addEventListener('touchstart', startDraw, { passive: false });
  canvas.addEventListener('touchmove', moveDraw, { passive: false });
  canvas.addEventListener('touchend', endDraw);

  return {
    reset: () => renderGuide(currentChar),
    loadCharacter: (char) => renderGuide(char),
    hasStrokes: () => strokeCount > 0
  };
})();
