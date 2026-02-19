function escapeHTML(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function generateSequenceHTML(mermaidSource, title) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHTML(title)} — Sequence Diagram</title>
<script src="https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"><\/script>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
  font-family: 'Segoe UI', system-ui, sans-serif;
  background: #1a1a2e;
  color: #ddd;
  overflow: hidden;
  height: 100vh;
}

#toolbar {
  position: fixed; top: 16px; right: 16px; z-index: 9999;
  display: flex; gap: 8px;
}
#toolbar button {
  padding: 8px 16px; border: 1px solid #444; border-radius: 6px;
  background: #2a2a4a; color: #ddd; cursor: pointer; font-size: 13px;
  transition: background 0.15s;
}
#toolbar button:hover { background: #3a3a5a; }

#container {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  cursor: grab;
}
#container.grabbing { cursor: grabbing; }

#diagram {
  transform-origin: 0 0;
  display: inline-block;
  padding: 60px 20px 20px;
}
</style>
</head>
<body>

<div id="toolbar">
  <button onclick="resetView()">Fit to Screen</button>
  <button onclick="downloadSVG()">Download SVG</button>
</div>

<div id="container">
  <div id="diagram" class="mermaid">
${escapeHTML(mermaidSource)}
  </div>
</div>

<script>
mermaid.initialize({
  startOnLoad: true,
  theme: 'dark',
  themeVariables: {
    background: '#1a1a2e',
    primaryColor: '#2a2a4a',
    primaryBorderColor: '#4FC3F7',
    primaryTextColor: '#ddd',
    secondaryColor: '#1e1e3a',
    tertiaryColor: '#2a2a4a',
    lineColor: '#607D8B',
    textColor: '#ddd',
    actorBkg: '#2a2a4a',
    actorBorder: '#4FC3F7',
    actorTextColor: '#ddd',
    actorLineColor: '#607D8B',
    signalColor: '#ddd',
    signalTextColor: '#ddd',
    labelBoxBkgColor: '#1e1e3a',
    labelBoxBorderColor: '#444',
    labelTextColor: '#ddd',
    loopTextColor: '#ddd',
    noteBkgColor: '#2a2a4a',
    noteBorderColor: '#FFB74D',
    noteTextColor: '#ddd',
    activationBkgColor: '#3a3a5a',
    activationBorderColor: '#4FC3F7',
    sequenceNumberColor: '#1a1a2e',
  },
  sequence: {
    mirrorActors: true,
    showSequenceNumbers: false,
    actorMargin: 80,
    diagramMarginX: 30,
    diagramMarginY: 20,
    width: 180,
    height: 50,
    useMaxWidth: false,
  },
});

// Pan & zoom state
let scale = 1;
let panX = 0;
let panY = 0;
let isPanning = false;
let startX, startY;
const minZoom = 0.1;
const maxZoom = 3;
const container = document.getElementById('container');
const diagram = document.getElementById('diagram');

function applyTransform() {
  diagram.style.transform = 'translate(' + panX + 'px, ' + panY + 'px) scale(' + scale + ')';
}

// Mouse wheel zoom (zoom toward cursor)
container.addEventListener('wheel', function(e) {
  e.preventDefault();
  const delta = e.deltaY > 0 ? 0.9 : 1.1;
  const newScale = Math.min(maxZoom, Math.max(minZoom, scale * delta));
  const rect = container.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  // Zoom toward mouse position
  panX = mx - (mx - panX) * (newScale / scale);
  panY = my - (my - panY) * (newScale / scale);
  scale = newScale;
  applyTransform();
}, { passive: false });

// Pan with mouse drag
container.addEventListener('mousedown', function(e) {
  if (e.button !== 0) return;
  isPanning = true;
  startX = e.clientX - panX;
  startY = e.clientY - panY;
  container.classList.add('grabbing');
});
window.addEventListener('mousemove', function(e) {
  if (!isPanning) return;
  panX = e.clientX - startX;
  panY = e.clientY - startY;
  applyTransform();
});
window.addEventListener('mouseup', function() {
  isPanning = false;
  container.classList.remove('grabbing');
});

function resetView() {
  const svg = diagram.querySelector('svg');
  if (!svg) return;
  const cw = container.clientWidth;
  const ch = container.clientHeight;
  const sw = svg.scrollWidth || svg.getBoundingClientRect().width / scale;
  const sh = svg.scrollHeight || svg.getBoundingClientRect().height / scale;
  const padding = 40;
  scale = Math.min((cw - padding * 2) / sw, (ch - padding * 2) / sh, 1);
  scale = Math.max(minZoom, Math.min(maxZoom, scale));
  panX = (cw - sw * scale) / 2;
  panY = (ch - sh * scale) / 2;
  applyTransform();
}

// Fit on load once mermaid renders
const observer = new MutationObserver(function(mutations) {
  for (const m of mutations) {
    if (diagram.querySelector('svg')) {
      observer.disconnect();
      setTimeout(resetView, 100);
      break;
    }
  }
});
observer.observe(diagram, { childList: true, subtree: true });

function downloadSVG() {
  const svg = document.querySelector('#diagram svg');
  if (!svg) return;
  const data = new XMLSerializer().serializeToString(svg);
  const blob = new Blob([data], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '${escapeHTML(title).replace(/'/g, "\\'")}.svg';
  a.click();
  URL.revokeObjectURL(url);
}
<\/script>
</body>
</html>`;
}
