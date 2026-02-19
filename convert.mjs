#!/usr/bin/env node
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'fs';
import { basename, dirname, join, resolve } from 'path';
import { generateGraphHTML } from './generators/graphDiagram.mjs';
import { generateSequenceHTML } from './generators/sequenceDiagram.mjs';
import { generateIndexHTML } from './generators/indexPage.mjs';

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
      const isSequence = source.trimStart().startsWith('sequenceDiagram');
      blocks.push({ source, heading: lastHeading, type: isSequence ? 'sequence' : 'graph' });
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

    if (blocks.length === 0) {
      console.log(`Skipping ${mdFile}: no mermaid blocks found`);
      continue;
    }

    // Create folder for this MD file
    const folderPath = join(htmlDir, fileBasename);
    if (!existsSync(folderPath)) {
      mkdirSync(folderPath, { recursive: true });
    }

    const tabs = [];

    for (let i = 0; i < blocks.length; i++) {
      const { source, heading, type } = blocks[i];

      let outputName;
      if (blocks.length === 1) {
        outputName = heading ? toFilename(heading) : fileBasename;
      } else {
        outputName = heading ? toFilename(heading) : `${fileBasename}_${i + 1}`;
      }

      const title = heading || fileBasename.replace(/[_-]/g, ' ');
      const filename = outputName + '.html';

      let html;
      if (type === 'sequence') {
        html = generateSequenceHTML(source, title);
        console.log(`  ${mdFile} → ${fileBasename}/${filename} (sequence diagram)`);
      } else {
        html = generateGraphHTML(source, title);
        console.log(`  ${mdFile} → ${fileBasename}/${filename} (graph diagram)`);
      }

      writeFileSync(join(folderPath, filename), html, 'utf-8');
      tabs.push({ name: title, filename });
      totalGenerated++;
    }

    // Generate index.html with tabs
    const indexTitle = fileBasename.replace(/[_-]/g, ' ');
    const indexHTML = generateIndexHTML(indexTitle, tabs);
    writeFileSync(join(folderPath, 'index.html'), indexHTML, 'utf-8');
    console.log(`  ${mdFile} → ${fileBasename}/index.html (${tabs.length} tabs)`);
  }

  console.log(`\nDone: ${totalGenerated} diagram(s) generated in ${htmlDir}`);
}

main();
