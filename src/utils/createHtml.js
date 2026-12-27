// @ts-check

import { generateConsoleScript } from '../console-script'

/**
 * Create an index.html content from provided data
 * @param {object} params - The parameters
 * @param {string} params.css - CSS
 * @param {string} params.html - HTML content
 * @param {string} params.js - JavaScript
 * @param {number} [params.previewId] - Identifies the current sandbox document
 * @param {boolean} isEditor - Whether the code is being run in the editor or preview
 * @returns {string}
 */
export const createHtml = ({ css, html, js, previewId = 0 }, isEditor = false) => {
  const consoleScript = isEditor
    ? generateConsoleScript({ jsLineOffset: '__JS_LINE_OFFSET__', previewId })
    : ''

  const jsOpen = !js
    ? ''
    : isEditor
      ? `<script type="module">
codiPreviewPort.postMessage({ preview: 'exec-start' })
</script>
    <script type="module">`
      : '<script type="module">'

  const jsClose = !js
    ? ''
    : isEditor
      ? `
//# sourceURL=javascript.js
    </script>
    <script type="module">
codiPreviewPort.postMessage({ preview: 'done' })
</script>`
      : `
    </script>`

  const head = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    ${isEditor ? '<meta name="referrer" content="no-referrer" />' : ''}
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
      html, body { color: #111; }
      body { background-color: #fff; }
    </style>
    <style id="preview-style">
      ${css}
    </style>
    <style>
      head, base, datalist, link, meta, noembed, noframes, param, rp, script, style, template, title { display: none !important; }
    </style>
    `
  const body = `
  </head>
  <body>
    ${html}
    ${jsOpen}`

  const jsLineOffset = isEditor ? (head + consoleScript + body).split('\n').length : 0
  const script = consoleScript.replace('__JS_LINE_OFFSET__', String(jsLineOffset))

  return `${head}${script}${body}${js}${jsClose}
  </body>
</html>`
}
