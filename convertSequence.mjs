#!/usr/bin/env node
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'fs';
import { basename, dirname, join, resolve } from 'path';

// ============================================================
// HTML Generator for Sequence Diagrams (Mermaid.js native)
// ============================================================
function generateHTML(mermaidSource, title) {
  const escaped = mermaidSource.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$/g, '\\$');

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
  display: flex;
  flex-direction: column;
  min-height: 100vh;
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
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 60px 20px 20px;
  overflow: auto;
}

#diagram {
  max-width: 100%;
}

#diagram svg {
  max-width: 100%;
  height: auto;
}
</style>
</head>
<body>

<div id="toolbar">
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
    useMaxWidth: true,
  },
});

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

function escapeHTML(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ============================================================
// Extract mermaid blocks with their preceding headings
// ============================================================
function extractMermaidBlocks(content) {
  const blocks = [];
  const lines = content.split('\n');
  let lastHeading = null;

  for (let i = 0; i < lines.length; i++) {
    const headingMatch = lines[i].match(/^#{1,6}\s+(.+)/);
    if (headingMatch) {
      lastHeading = headingMatch[1].trim();
    }

    if (lines[i].trim() === '```mermaid') {
      const startLine = i + 1;
      let endLine = startLine;
      while (endLine < lines.length && lines[endLine].trim() !== '```') {
        endLine++;
      }
      const source = lines.slice(startLine, endLine).join('\n');
      blocks.push({ source, heading: lastHeading });
      i = endLine;
    }
  }

  return blocks;
}

// ============================================================
// Sanitize a string for use as a filename
// ============================================================
function toFilename(str) {
  return str.replace(/[<>:"/\\|?*]+/g, '').replace(/\s+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
}

// ============================================================
// CLI Entry Point
// ============================================================
function main() {
  const scriptDir = dirname(resolve(process.argv[1]));
  const mdDir = join(scriptDir, 'MdFiles');
  const htmlDir = join(scriptDir, 'html');

  if (!existsSync(mdDir)) {
    console.error(`Error: MdFiles directory not found at ${mdDir}`);
    process.exit(1);
  }

  if (!existsSync(htmlDir)) {
    mkdirSync(htmlDir, { recursive: true });
  }

  const mdFiles = readdirSync(mdDir).filter(f => f.endsWith('.md'));
  if (mdFiles.length === 0) {
    console.error('No .md files found in', mdDir);
    process.exit(1);
  }

  let totalGenerated = 0;

  for (const mdFile of mdFiles) {
    const inputPath = join(mdDir, mdFile);
    const inputContent = readFileSync(inputPath, 'utf-8');
    const fileBasename = basename(mdFile, '.md');
    const blocks = extractMermaidBlocks(inputContent);

    // Filter to only sequence diagram blocks
    const seqBlocks = blocks.filter(b => b.source.trimStart().startsWith('sequenceDiagram'));

    if (seqBlocks.length === 0) {
      continue;
    }

    for (let i = 0; i < seqBlocks.length; i++) {
      const { source, heading } = seqBlocks[i];

      let outputName;
      if (seqBlocks.length === 1) {
        outputName = heading ? toFilename(heading) : fileBasename;
      } else {
        outputName = heading ? toFilename(heading) : `${fileBasename}_seq_${i + 1}`;
      }

      const title = heading || fileBasename.replace(/[_-]/g, ' ');
      console.log(`${mdFile} → ${outputName}.html (sequence diagram)`);

      const html = generateHTML(source, title);
      writeFileSync(join(htmlDir, outputName + '.html'), html, 'utf-8');
      totalGenerated++;
    }
  }

  console.log(`\nDone: ${totalGenerated} sequence diagram HTML file(s) generated in ${htmlDir}`);
}

main();
