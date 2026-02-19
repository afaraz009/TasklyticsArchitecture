#!/usr/bin/env node
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'fs';
import { basename, dirname, join, resolve } from 'path';

// ============================================================
// Color palette for top-level subgraphs (auto-assigned in order)
// ============================================================
const PALETTE = [
  { border: '#4FC3F7', bg: 'rgba(79,195,247,0.10)',  text: '#4FC3F7',  inner: { border: '#81D4FA', bg: 'rgba(79,195,247,0.06)',  text: '#B3E5FC' } },
  { border: '#FFB74D', bg: 'rgba(255,183,77,0.10)',   text: '#FFB74D',  inner: { border: '#FFCC80', bg: 'rgba(255,183,77,0.06)',   text: '#FFE0B2' } },
  { border: '#81C784', bg: 'rgba(129,199,132,0.10)',  text: '#81C784',  inner: { border: '#A5D6A7', bg: 'rgba(129,199,132,0.06)',  text: '#C8E6C9' } },
  { border: '#E57373', bg: 'rgba(229,115,115,0.10)',  text: '#E57373',  inner: { border: '#EF9A9A', bg: 'rgba(229,115,115,0.06)',  text: '#FFCDD2' } },
  { border: '#7E57C2', bg: 'rgba(126,87,194,0.10)',   text: '#7E57C2',  inner: { border: '#9575CD', bg: 'rgba(149,117,205,0.08)', text: '#B39DDB' } },
  { border: '#4DB6AC', bg: 'rgba(77,182,172,0.10)',   text: '#4DB6AC',  inner: { border: '#80CBC4', bg: 'rgba(77,182,172,0.06)',   text: '#B2DFDB' } },
  { border: '#FF8A65', bg: 'rgba(255,138,101,0.10)',  text: '#FF8A65',  inner: { border: '#FFAB91', bg: 'rgba(255,138,101,0.06)',  text: '#FFCCBC' } },
  { border: '#F06292', bg: 'rgba(240,98,146,0.10)',   text: '#F06292',  inner: { border: '#F48FB1', bg: 'rgba(240,98,146,0.06)',   text: '#F8BBD0' } },
  { border: '#292d5f', bg: 'rgba(255,213,79,0.10)',   text: '#292d5f',  inner: { border: '#383b61', bg: 'rgba(255,213,79,0.06)',   text: '#FFF8E1' } },
  { border: '#151819', bg: 'rgba(77,208,225,0.10)',   text: '#4DD0E1',  inner: { border: '#80DEEA', bg: 'rgba(77,208,225,0.06)',   text: '#B2EBF2' } },
  { border: '#AED581', bg: 'rgba(174,213,129,0.10)',  text: '#AED581',  inner: { border: '#C5E1A5', bg: 'rgba(174,213,129,0.06)',  text: '#DCEDC8' } },
  { border: '#CE93D8', bg: 'rgba(206,147,216,0.10)',  text: '#CE93D8',  inner: { border: '#E1BEE7', bg: 'rgba(206,147,216,0.06)',  text: '#F3E5F5' } },
];

const STANDALONE_COLOR = { border: '#90A4AE', bg: 'rgba(144,164,174,0.15)', text: '#B0BEC5' };

// ============================================================
// Mermaid Parser
// ============================================================
function parseMermaid(source) {
  const lines = source.split('\n');
  let direction = 'TB';
  const subgraphs = [];          // { id, label, parentId }
  const subgraphStack = [];      // stack of subgraph ids during parsing
  const nodeMap = new Map();     // id -> { id, label, parent }
  const edges = [];              // { source, target, label, dashed }
  const subgraphIds = new Set(); // quick lookup

  // Ensure a node exists in the map
  function ensureNode(id, label) {
    if (!nodeMap.has(id)) {
      nodeMap.set(id, {
        id,
        label: label || id,
        parent: subgraphStack.length > 0 ? subgraphStack[subgraphStack.length - 1] : null,
      });
    } else if (label && nodeMap.get(id).label === id) {
      // Upgrade bare-id label if a richer label is found
      nodeMap.get(id).label = label;
    }
  }

  // Extract label from node declaration: ID["Label"] or ID
  function parseNodeDecl(raw) {
    raw = raw.trim();
    // Match ID["Label"] or ID["Label<br/>..."]
    const m = raw.match(/^([A-Za-z0-9_-]+)\s*\["(.+?)"\]\s*$/);
    if (m) return { id: m[1], label: m[2].replace(/<br\s*\/?>/gi, '\n') };
    // Match ID[Label] (without quotes)
    const m2 = raw.match(/^([A-Za-z0-9_-]+)\s*\[(.+?)\]\s*$/);
    if (m2) return { id: m2[1], label: m2[2].replace(/<br\s*\/?>/gi, '\n') };
    // Bare ID
    const m3 = raw.match(/^([A-Za-z0-9_-]+)\s*$/);
    if (m3) return { id: m3[1], label: null };
    return null;
  }

  // Parse edge label: -->|"label"|, -->|label|, or just -->
  // Returns { arrow, label, dashed }
  function parseArrow(arrowPart) {
    arrowPart = arrowPart.trim();
    let dashed = false;
    let label = '';

    // Check for dashed arrow styles: -.-> or -..->
    if (arrowPart.includes('-.')) {
      dashed = true;
    }

    // Extract label from |"label"| or |label|
    const labelMatch = arrowPart.match(/\|\s*"?(.+?)"?\s*\|/);
    if (labelMatch) {
      label = labelMatch[1];
    }

    return { label, dashed };
  }

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();

    // Skip empty lines and comments
    if (!line || line.startsWith('%%')) continue;

    // Direction
    const dirMatch = line.match(/^graph\s+(TB|BT|LR|RL)\s*$/);
    if (dirMatch) {
      direction = dirMatch[1];
      continue;
    }

    // Subgraph start
    // Supports: subgraph ID["Label"], subgraph ID[Label], subgraph ID, subgraph "Label"
    const sgMatch = line.match(/^subgraph\s+([A-Za-z0-9_-]+)\s*(?:\["(.+?)"\]|\[(.+?)\])?\s*$/)
      || line.match(/^subgraph\s+"(.+?)"\s*$/);
    if (sgMatch) {
      let sgId, sgLabel;
      if (sgMatch[2] || sgMatch[3]) {
        // subgraph ID["Label"] or subgraph ID[Label]
        sgId = sgMatch[1];
        sgLabel = (sgMatch[2] || sgMatch[3]).replace(/<br\s*\/?>/gi, '\n');
      } else {
        // subgraph ID  or  subgraph "Label"
        const raw = sgMatch[1];
        // If the match came from the quoted form, generate an ID from the label
        sgLabel = raw;
        sgId = raw.replace(/[^A-Za-z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '') || `sg_${subgraphs.length}`;
      }
      const parentId = subgraphStack.length > 0 ? subgraphStack[subgraphStack.length - 1] : null;
      subgraphs.push({ id: sgId, label: sgLabel, parentId });
      subgraphIds.add(sgId);
      subgraphStack.push(sgId);
      continue;
    }

    // End subgraph
    if (line === 'end') {
      subgraphStack.pop();
      continue;
    }

    // Try to parse as edge line(s)
    // Patterns: A --> B, A -->|"label"| B, A -.->|"label"| B, A --> B & C
    // An edge line must contain an arrow operator preceded by whitespace
    if (line.match(/\s-->|\s-\.+->/)) {
      parseEdgeLine(line);
      continue;
    }

    // Standalone node declaration (no arrow)
    const nodeDecl = parseNodeDecl(line);
    if (nodeDecl) {
      ensureNode(nodeDecl.id, nodeDecl.label ? nodeDecl.label : null);
    }
  }

  function parseEdgeLine(line) {
    // Split the line by arrow operators, keeping the arrows
    // Arrows must be preceded by whitespace to avoid matching hyphens in node IDs
    // Supported: -->, -.->
    const parts = [];
    const arrowInfos = [];
    let remaining = line;

    while (true) {
      // Match arrow preceded by whitespace: --> or -.-> with optional |"label"|
      const am = remaining.match(/\s(-->|-\.+->)\s*(\|\s*"?([^|]*?)"?\s*\|)?/);
      if (!am) break;

      const idx = am.index;
      const before = remaining.substring(0, idx).trim();
      if (before) parts.push(before);

      const fullMatchLen = am[0].length;
      const dashed = am[1].includes('.');
      const label = am[3] ? am[3].trim() : '';
      arrowInfos.push({ label, dashed });

      remaining = remaining.substring(idx + fullMatchLen).trim();
    }
    if (remaining) parts.push(remaining);

    if (parts.length < 2) return; // no valid edge found

    // Now expand & in each part and create edges between consecutive parts
    for (let pi = 0; pi < parts.length - 1; pi++) {
      const sourcesPart = parts[pi];
      const targetsPart = parts[pi + 1];
      const arrowInfo = arrowInfos[pi] || { label: '', dashed: false };

      // Parse & separated node references
      const sourceNodes = sourcesPart.split('&').map(s => s.trim()).filter(Boolean);
      const targetNodes = targetsPart.split('&').map(s => s.trim()).filter(Boolean);

      for (const srcRaw of sourceNodes) {
        const srcDecl = parseNodeDecl(srcRaw);
        if (!srcDecl) continue;
        ensureNode(srcDecl.id, srcDecl.label);

        for (const tgtRaw of targetNodes) {
          const tgtDecl = parseNodeDecl(tgtRaw);
          if (!tgtDecl) continue;
          ensureNode(tgtDecl.id, tgtDecl.label);

          edges.push({
            source: srcDecl.id,
            target: tgtDecl.id,
            label: arrowInfo.label,
            dashed: arrowInfo.dashed,
          });
        }
      }
    }
  }

  // Fix parent assignments: nodes inside subgraphs that were referenced
  // outside get their parent from where they were first declared.
  // But we need nodes that only appear in edges to get proper parents too.
  // The ensureNode function already sets parent based on stack at time of call.
  // However, for nodes that are subgraph IDs themselves, don't set a parent from edges.

  // Build subgraph parent map
  const sgParentMap = new Map();
  for (const sg of subgraphs) {
    sgParentMap.set(sg.id, sg.parentId);
  }

  // For subgraph nodes, set parent from subgraph definition
  for (const sg of subgraphs) {
    if (nodeMap.has(sg.id)) {
      nodeMap.get(sg.id).parent = sg.parentId;
      nodeMap.get(sg.id).label = sg.label;
    } else {
      nodeMap.set(sg.id, { id: sg.id, label: sg.label, parent: sg.parentId });
    }
  }

  // Determine top-level subgraph ancestor for color assignment
  function getTopLevelAncestor(nodeId) {
    let current = nodeId;
    let ancestor = null;
    while (current) {
      if (subgraphIds.has(current)) ancestor = current;
      current = sgParentMap.get(current) || (nodeMap.has(current) ? nodeMap.get(current).parent : null);
      if (current === ancestor) break; // prevent infinite loop
    }
    return ancestor;
  }

  // Assign color groups
  const topLevelSubgraphs = subgraphs.filter(sg => sg.parentId === null);
  const colorAssignment = new Map(); // colorGroupName -> palette entry
  let colorIdx = 0;

  for (const sg of topLevelSubgraphs) {
    const paletteEntry = PALETTE[colorIdx % PALETTE.length];
    colorAssignment.set(sg.id, paletteEntry);
    colorIdx++;
  }

  // Build final node list with colorGroup
  const nodes = [];
  const colorMapEntries = new Map(); // colorGroupKey -> { bg, border, text }

  for (const [id, node] of nodeMap) {
    const topAncestor = getTopLevelAncestor(id);
    let colorGroupKey;
    let colors;

    if (topAncestor && colorAssignment.has(topAncestor)) {
      const palette = colorAssignment.get(topAncestor);
      if (id === topAncestor) {
        // Top-level subgraph itself
        colorGroupKey = id;
        colors = { bg: palette.bg, border: palette.border, text: palette.text };
      } else if (subgraphIds.has(id)) {
        // Nested subgraph → use inner colors
        colorGroupKey = topAncestor + '-inner';
        colors = { bg: palette.inner.bg, border: palette.inner.border, text: palette.inner.text };
      } else {
        // Leaf node inside this top-level subgraph
        // If directly inside top-level, use top color; if nested, use inner
        const directParent = node.parent;
        if (directParent === topAncestor) {
          colorGroupKey = topAncestor;
          colors = { bg: palette.bg, border: palette.border, text: palette.text };
        } else {
          colorGroupKey = topAncestor + '-inner';
          colors = { bg: palette.inner.bg, border: palette.inner.border, text: palette.inner.text };
        }
      }
    } else {
      // Standalone node (not inside any subgraph)
      colorGroupKey = 'standalone';
      colors = STANDALONE_COLOR;
    }

    if (!colorMapEntries.has(colorGroupKey)) {
      colorMapEntries.set(colorGroupKey, colors);
    }

    nodes.push({
      data: {
        id: node.id,
        label: node.label,
        ...(node.parent ? { parent: node.parent } : {}),
        colorGroup: colorGroupKey,
      }
    });
  }

  // Build legend entries from top-level subgraphs
  const legendEntries = [];
  for (const sg of topLevelSubgraphs) {
    const palette = colorAssignment.get(sg.id);
    legendEntries.push({ label: sg.label, color: palette.border });
  }
  // Check if there are standalone nodes
  const hasStandalone = nodes.some(n => n.data.colorGroup === 'standalone');
  if (hasStandalone) {
    legendEntries.push({ label: 'Standalone', color: STANDALONE_COLOR.border });
  }

  return {
    direction,
    nodes,
    edges: edges.map(e => ({
      data: {
        source: e.source,
        target: e.target,
        ...(e.label ? { label: e.label } : {}),
        ...(e.dashed ? { dashed: true } : {}),
      }
    })),
    colorMap: Object.fromEntries(colorMapEntries),
    legendEntries,
  };
}

// ============================================================
// HTML Generator
// ============================================================
function generateHTML(parsed, title) {
  const { direction, nodes, edges, colorMap, legendEntries } = parsed;

  const elementsJSON = JSON.stringify({ nodes, edges }, null, 2);
  const colorMapJSON = JSON.stringify(colorMap, null, 2);

  const legendHTML = legendEntries
    .map(e => `  <div class="legend-item"><div class="legend-swatch" style="background:${e.color}"></div>${escapeHTML(e.label)}</div>`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHTML(title)} — Interactive Viewer</title>
<script src="https://unpkg.com/cytoscape@3.30.4/dist/cytoscape.min.js"><\/script>
<script src="https://unpkg.com/dagre@0.8.5/dist/dagre.min.js"><\/script>
<script src="https://unpkg.com/cytoscape-dagre@2.5.0/cytoscape-dagre.js"><\/script>
<script src="https://unpkg.com/layout-base@2.0.1/layout-base.js"><\/script>
<script src="https://unpkg.com/cose-base@2.2.0/cose-base.js"><\/script>
<script src="https://unpkg.com/cytoscape-cose-bilkent@4.1.0/cytoscape-cose-bilkent.js"><\/script>
<script src="https://unpkg.com/cytoscape-expand-collapse@4.1.0/cytoscape-expand-collapse.js"><\/script>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: 'Segoe UI', system-ui, sans-serif; background: #1a1a2e; overflow: hidden; }
#cy { width: 100vw; height: 100vh; position: relative; z-index: 0; }

#toolbar {
  position: fixed; top: 16px; right: 16px; z-index: 9999;
  display: flex; gap: 8px; pointer-events: auto;
}
#toolbar button {
  padding: 8px 16px; border: 1px solid #444; border-radius: 6px;
  background: #2a2a4a; color: #ddd; cursor: pointer; font-size: 13px;
  transition: background 0.15s;
}
#toolbar button:hover { background: #3a3a5a; }

#legend {
  position: fixed; bottom: 16px; left: 16px; z-index: 9999; pointer-events: auto;
  background: rgba(30,30,50,0.92); border: 1px solid #444; border-radius: 8px;
  padding: 12px 16px; color: #ccc; font-size: 12px;
}
#legend h3 { margin-bottom: 8px; font-size: 13px; color: #fff; }
.legend-item { display: flex; align-items: center; gap: 8px; margin: 4px 0; }
.legend-swatch {
  width: 14px; height: 14px; border-radius: 3px; flex-shrink: 0;
}

#tooltip {
  position: fixed; z-index: 20; pointer-events: none;
  background: rgba(20,20,40,0.95); border: 1px solid #666; border-radius: 6px;
  padding: 8px 12px; color: #eee; font-size: 12px; max-width: 300px;
  display: none; white-space: pre-wrap;
}
</style>
</head>
<body>

<div id="cy"></div>

<div id="toolbar">
  <button onclick="expandAll()">Expand All</button>
  <button onclick="collapseAll()">Collapse All</button>
  <button onclick="cy.fit(null, 40)">Fit to Screen</button>
</div>

<div id="legend">
  <h3>Subgraphs</h3>
${legendHTML}
</div>

<div id="tooltip"></div>

<script>
// === DATA ===
const elements = ${elementsJSON};

// === COLOR MAP ===
const colorMap = ${colorMapJSON};

// Build style array
function buildStyles() {
  const styles = [
    {
      selector: 'node',
      style: {
        'label': 'data(label)',
        'text-valign': 'center',
        'text-halign': 'center',
        'font-size': '11px',
        'color': '#ddd',
        'text-wrap': 'wrap',
        'text-max-width': '160px',
        'background-color': '#2a2a4a',
        'border-width': 2,
        'border-color': '#555',
        'shape': 'roundrectangle',
        'padding': '12px',
        'width': 'label',
        'height': 'label',
      }
    },
    {
      selector: ':parent',
      style: {
        'text-valign': 'top',
        'text-halign': 'center',
        'font-size': '13px',
        'font-weight': 'bold',
        'padding': '20px',
        'background-opacity': 0.6,
        'border-width': 2,
        'border-style': 'solid',
        'min-width': '100px',
        'min-height': '60px',
      }
    },
    {
      selector: 'edge',
      style: {
        'width': 1.5,
        'line-color': '#607D8B',
        'target-arrow-color': '#607D8B',
        'target-arrow-shape': 'triangle',
        'curve-style': 'bezier',
        'arrow-scale': 0.8,
        'label': 'data(label)',
        'font-size': '9px',
        'color': '#999',
        'text-rotation': 'autorotate',
        'text-margin-y': -8,
        'text-background-color': '#1a1a2e',
        'text-background-opacity': 0.8,
        'text-background-padding': '2px',
      }
    },
    {
      selector: 'edge[?dashed]',
      style: {
        'line-style': 'dashed',
        'line-dash-pattern': [6, 3],
        'line-color': '#78909C',
        'target-arrow-color': '#78909C',
      }
    },
    {
      selector: 'node.cy-expand-collapse-collapsed-node',
      style: {
        'border-style': 'double',
        'border-width': 4,
      }
    },
  ];

  for (const [group, colors] of Object.entries(colorMap)) {
    styles.push({
      selector: 'node[colorGroup="' + group + '"]',
      style: {
        'border-color': colors.border,
        'color': colors.text,
      }
    });
    styles.push({
      selector: ':parent[colorGroup="' + group + '"]',
      style: {
        'background-color': colors.bg,
        'border-color': colors.border,
        'color': colors.text,
      }
    });
  }

  return styles;
}

// === INIT ===
const cy = cytoscape({
  container: document.getElementById('cy'),
  elements: elements,
  style: buildStyles(),
  layout: { name: 'preset' },
  wheelSensitivity: 0.3,
  minZoom: 0.1,
  maxZoom: 3,
});

// Run dagre layout
cy.layout({
  name: 'dagre',
  rankDir: '${direction}',
  nodeSep: 30,
  rankSep: 50,
  edgeSep: 15,
  padding: 40,
  animate: false,
}).run();

// Init expand-collapse
const api = cy.expandCollapse({
  layoutBy: {
    name: 'dagre',
    rankDir: '${direction}',
    nodeSep: 30,
    rankSep: 50,
    animate: true,
    animationDuration: 300,
  },
  fisheye: false,
  animate: true,
  animationDuration: 300,
  undoable: false,
  cueEnabled: false,
});

function expandAll() {
  api.expandAll();
  cy.layout({
    name: 'dagre',
    rankDir: '${direction}',
    nodeSep: 30,
    rankSep: 50,
    animate: true,
    animationDuration: 400,
    padding: 40,
  }).run();
}

function collapseAll() {
  api.collapseAll();
  cy.layout({
    name: 'dagre',
    rankDir: '${direction}',
    nodeSep: 30,
    rankSep: 50,
    animate: true,
    animationDuration: 400,
    padding: 40,
  }).run();
}

cy.on('tap', 'node', function(evt) {
  const node = evt.target;
  if (api.isExpandable(node)) {
    api.expand(node);
  } else if (api.isCollapsible(node)) {
    api.collapse(node);
  }
});

const tooltip = document.getElementById('tooltip');
cy.on('mouseover', 'node', function(evt) {
  const node = evt.target;
  const label = node.data('label');
  if (label) {
    tooltip.textContent = label;
    tooltip.style.display = 'block';
  }
});
cy.on('mouseout', 'node', function() {
  tooltip.style.display = 'none';
});
cy.on('mousemove', function(evt) {
  if (tooltip.style.display === 'block') {
    tooltip.style.left = (evt.originalEvent.clientX + 14) + 'px';
    tooltip.style.top = (evt.originalEvent.clientY + 14) + 'px';
  }
});

cy.fit(null, 40);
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
    // Track headings
    const headingMatch = lines[i].match(/^#{1,6}\s+(.+)/);
    if (headingMatch) {
      lastHeading = headingMatch[1].trim();
    }

    // Detect mermaid block start
    if (lines[i].trim() === '```mermaid') {
      const startLine = i + 1;
      let endLine = startLine;
      while (endLine < lines.length && lines[endLine].trim() !== '```') {
        endLine++;
      }
      const source = lines.slice(startLine, endLine).join('\n');
      blocks.push({ source, heading: lastHeading });
      i = endLine; // skip past closing ```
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

    if (blocks.length === 0) {
      console.log(`Skipping ${mdFile}: no mermaid blocks found`);
      continue;
    }

    for (let i = 0; i < blocks.length; i++) {
      const { source, heading } = blocks[i];

      // Determine output filename
      let outputName;
      if (blocks.length === 1) {
        // Single mermaid block: use the heading if available, otherwise the file basename
        outputName = heading ? toFilename(heading) : fileBasename;
      } else {
        // Multiple mermaid blocks: use heading if available, otherwise basename + index
        outputName = heading ? toFilename(heading) : `${fileBasename}_${i + 1}`;
      }

      const title = heading || fileBasename.replace(/[_-]/g, ' ');
      const parsed = parseMermaid(source);
      console.log(`${mdFile} → ${outputName}.html (${parsed.nodes.length} nodes, ${parsed.edges.length} edges)`);

      const html = generateHTML(parsed, title);
      writeFileSync(join(htmlDir, outputName + '.html'), html, 'utf-8');
      totalGenerated++;
    }
  }

  console.log(`\nDone: ${totalGenerated} HTML file(s) generated in ${htmlDir}`);
}

main();
