function escapeHTML(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Generate a tabbed index page that loads diagram HTMLs via iframes.
 * @param {string} title - Page title
 * @param {{name: string, filename: string}[]} tabs - Tab entries
 */
export function generateIndexHTML(title, tabs) {
  const tabButtonsHTML = tabs
    .map((t, i) => `      <button class="tab-btn${i === 0 ? ' active' : ''}" onclick="switchTab(${i}, this)">${escapeHTML(t.name)}</button>`)
    .join('\n');

  const tabFilenames = JSON.stringify(tabs.map(t => t.filename));

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHTML(title)} — Diagrams</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
  font-family: 'Segoe UI', system-ui, sans-serif;
  background: #1a1a2e;
  color: #ddd;
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
}

#tab-bar {
  display: flex;
  gap: 0;
  background: #16162b;
  border-bottom: 2px solid #2a2a4a;
  padding: 0 12px;
  flex-shrink: 0;
  overflow-x: auto;
}

.tab-btn {
  padding: 12px 24px;
  border: none;
  background: transparent;
  color: #888;
  cursor: pointer;
  font-size: 14px;
  font-family: inherit;
  border-bottom: 3px solid transparent;
  transition: color 0.15s, border-color 0.15s, background 0.15s;
  white-space: nowrap;
}
.tab-btn:hover {
  color: #ccc;
  background: rgba(255,255,255,0.03);
}
.tab-btn.active {
  color: #4FC3F7;
  border-bottom-color: #4FC3F7;
}

#diagram-frame {
  flex: 1;
  border: none;
  width: 100%;
}
</style>
</head>
<body>

<div id="tab-bar">
${tabButtonsHTML}
</div>

<iframe id="diagram-frame" src="${escapeHTML(tabs[0]?.filename || '')}"></iframe>

<script>
const filenames = ${tabFilenames};

function switchTab(index, btn) {
  document.getElementById('diagram-frame').src = filenames[index];
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}
<\/script>
</body>
</html>`;
}
