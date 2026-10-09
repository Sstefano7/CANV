import { readFile, writeFile } from 'node:fs/promises';

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath) {
  throw new Error('Uso: node render-tournament-pdf.mjs <entrada.md> <salida.html>');
}

const markdown = await readFile(inputPath, 'utf8');

function escapeHtml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inline(value) {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
}

let coverOpen = false;
let sectionOpen = false;
let listOpen = false;
const output = [];

function closeList() {
  if (listOpen) {
    output.push('</ul>');
    listOpen = false;
  }
}

for (const line of markdown.split(/\r?\n/)) {
  if (line.startsWith('# ')) {
    output.push(
      `<header class="cover"><p class="eyebrow">Liga Federalense de Futbol</p><h1>${inline(line.slice(2))}</h1>`,
    );
    coverOpen = true;
    continue;
  }
  if (line.startsWith('## ')) {
    closeList();
    if (sectionOpen) output.push('</section>');
    else if (coverOpen) output.push('</header>');
    output.push(`<section><h2>${inline(line.slice(3))}</h2>`);
    sectionOpen = true;
    continue;
  }
  if (line.startsWith('- ')) {
    if (!listOpen) {
      output.push('<ul>');
      listOpen = true;
    }
    output.push(`<li>${inline(line.slice(2))}</li>`);
    continue;
  }
  if (!line.trim()) continue;
  closeList();
  output.push(`<p>${inline(line)}</p>`);
}

closeList();
if (sectionOpen) output.push('</section>');
else if (coverOpen) output.push('</header>');

const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Resumen del torneo</title>
  <style>
    @page { size: A4; margin: 16mm 15mm 18mm; }
    body { color: #13202d; font-family: Arial, sans-serif; font-size: 10.3pt; line-height: 1.38; }
    .cover { border-top: 8px solid #0b4b88; display: flex; flex-direction: column; height: 235mm; justify-content: center; }
    h1 { color: #0b4b88; font-size: 34pt; line-height: 1; margin: 0 0 14pt; }
    h2 { border-bottom: 3px solid #0b4b88; break-before: page; color: #0b4b88; font-size: 22pt; margin: 0 0 18pt; padding-bottom: 7pt; }
    p { margin: 0 0 7pt; }
    p strong { color: #0b4b88; font-size: 11pt; }
    .eyebrow { color: #c28b16; font-size: 11pt; font-weight: bold; letter-spacing: 1.3pt; }
    ul { margin: 8pt 0; padding-left: 18pt; }
    li { margin: 5pt 0; }
    code { background: #edf3f8; font-family: Consolas, monospace; padding: 1pt 3pt; }
  </style>
</head>
<body>${output.join('\n')}</body>
</html>`;

await writeFile(outputPath, html, 'utf8');
