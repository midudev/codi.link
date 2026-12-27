/** @param {{ jsLineOffset?: number | string, previewId?: number }} [options] */
export const generateConsoleScript = ({ jsLineOffset = 0, previewId = 0 } = {}) => {
  const readyId = Number.isInteger(previewId) ? previewId : 0

  return `<script>
    const codiPreviewPort = ((w) => {
      const { port1, port2 } = new MessageChannel()
      w.parent.postMessage({ preview: 'ready', id: ${readyId} }, '*', [port2])

      const JS_LINE_OFFSET = ${jsLineOffset}

      const parseStackLocation = (stack) => {
        const frames = (stack || '').split('\\n')

        for (const frame of frames) {
          if (frame.includes('console-script')) continue

          const userMatch = frame.match(/javascript\\.js:(\\d+)(?::(\\d+))?/)
          if (userMatch) {
            return { line: Number(userMatch[1]), column: Number(userMatch[2] || 1) }
          }

          const isDocumentFrame = /about:srcdoc|<anonymous>|blob:/.test(frame)
          if (!isDocumentFrame) continue

          const docMatch = frame.match(/:(\\d+):(\\d+)\\)?$/)
          if (docMatch) {
            const line = Number(docMatch[1]) - JS_LINE_OFFSET + 1
            if (line > 0) {
              return { line, column: Number(docMatch[2]) }
            }
          }
        }

        return null
      }

      const getCallerLocation = () => parseStackLocation(new Error().stack)

      const toUserLocation = (lineno, colno, filename) => {
        if (!lineno) return null
        const name = String(filename || '')
        if (name.includes('console-script')) return null
        if (name.includes('javascript.js')) {
          return { line: lineno, column: colno || 1 }
        }
        const line = lineno - JS_LINE_OFFSET + 1
        return line > 0 ? { line, column: colno || 1 } : null
      }

      const pushToConsole = (payload, type, location) => {
        const resolvedLocation = location !== undefined
          ? location
          : (type.startsWith('log:') ? getCallerLocation() : null)

        port1.postMessage({
          console: {
            payload: payload,
            type: type,
            location: resolvedLocation
          }
        })
      }

      port1.onmessage = ({ data }) => {
        if (typeof data !== 'string') return
        const styleEl = w.document.getElementById('preview-style')
        if (styleEl) styleEl.textContent = data
      }

      // srcdoc inherits the playground URL, so href="#" / "" would load
      // the editor inside the preview. Keep in-page hashes in the iframe.
      const isInPageHref = (value) => {
        const href = (value || '').trim()
        return href === '' || href.charAt(0) === '#'
      }

      w.document.addEventListener('click', (event) => {
        const link = event.target.closest?.('a[href], area[href]')
        if (!link || !isInPageHref(link.getAttribute('href'))) return

        event.preventDefault()

        const id = (link.getAttribute('href') || '').trim().slice(1)
        if (!id) return

        let decoded = id
        try { decoded = decodeURIComponent(id) } catch (error) {}

        const target = w.document.getElementById(decoded) || w.document.getElementsByName(decoded)[0]
        target?.scrollIntoView()
      }, true)

      w.document.addEventListener('submit', (event) => {
        const form = event.target
        if (form?.tagName !== 'FORM' || !isInPageHref(form.getAttribute('action'))) return
        event.preventDefault()
      }, true)

      const reportError = (line, column, message, filename) => {
        const location = toUserLocation(line, column, filename)
        pushToConsole({
          line: location?.line ?? line,
          column: location?.column ?? column,
          message
        }, 'error', location)
      }

      w.addEventListener('error', (event) => {
        reportError(event.lineno, event.colno, event.message, event.filename)
      })

      w.addEventListener('unhandledrejection', (event) => {
        const reason = event.reason
        const message = reason?.message || String(reason)
        const location = reason?.stack ? parseStackLocation(reason.stack) : null
        pushToConsole({
          line: location?.line ?? 0,
          column: location?.column ?? 0,
          message
        }, 'error', location)
      })

      const encodeFunction = (fn) => ({
        type: 'function',
        name: fn.name || '(anonymous)',
        async: fn.constructor?.name === 'AsyncFunction',
        generator: fn.constructor?.name === 'GeneratorFunction',
        content: fn.toString()
      })

      const encode = (value, seen) => {
        if (typeof value === 'function') return encodeFunction(value)
        if (typeof value === 'symbol') return { type: 'unknown', value: String(value) }
        
        // primitives
        if (value === null || typeof value !== 'object') return value

        // circular detection
        if (seen.has(value)) return { type: 'circular' }
        seen.add(value)
        
        if (Array.isArray(value)) {
          return value.map(item => encode(item, seen))
        }

        if (value instanceof RegExp) {
          return { type: 'regexp', value: value.toString() }
        }

        if (value instanceof Date) {
          return { type: 'date', value: Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString() }
        }

        if (value instanceof Set) {
          const values = []
          for (const v of value.values()) {
            values.push(encode(v, seen))
          }
          return { type: 'set', size: value.size, values }
        }

        if (value instanceof Map) {
          const entries = []
          for (const [k, v] of value.entries()) {
            entries.push([encode(k, seen), encode(v, seen)])
          }
          return { type: 'map', size: value.size, entries }
        }

        if (value.constructor === Object) {
          const out = Object.create(null)
          const keys = Reflect.ownKeys(value) // includes symbols
          
          for (const key of keys) {
            const outKey = typeof key === 'symbol' ? key.toString() : key
            out[outKey] = encode(value[key], seen)
          }

          return out
        }

        // Fallback: try to serialize toString (safe)
        try {
          return { type: 'unknown', value: value.toString() }
        } catch (e) {
          return { type: 'unknown', value: Object.prototype.toString.call(value) }
        }
      }

      const serialize = (args) => args.map(arg => encode(arg, new WeakSet()))

      const counts = {}
      const timers = {}

      const console = {
        log: function(...args){
          pushToConsole(serialize(args), "log:log")
        },
        error: function(...args){
          pushToConsole(serialize(args), "log:error")
        },
        warn: function(...args){
          pushToConsole(serialize(args), "log:warn")
        },
        info: function(...args){
          pushToConsole(serialize(args), "log:info")
        },
        debug: function(...args){
          pushToConsole(serialize(args), "log:debug")
        },
        table: function(data){
          pushToConsole(serialize([data]), "log:table")
        },
        count: function(label = 'default'){
          counts[label] = (counts[label] || 0) + 1
          pushToConsole(serialize([label + ": " + counts[label]]), "log:count")
        },
        countReset: function(label = 'default'){
          counts[label] = 0
        },
        trace: function(...args){
          const stack = new Error().stack
          pushToConsole(serialize([...args, stack]), "log:trace")
        },
        dir: function(obj){
          pushToConsole(serialize([obj]), "log:dir")
        },
        dirxml: function(obj){
          pushToConsole(serialize([obj]), "log:dirxml")
        },
        time: function(label = 'default'){
          timers[label] = performance.now()
        },
        timeEnd: function(label = 'default'){
          if (timers[label]) {
            const duration = performance.now() - timers[label]
            pushToConsole(serialize([label + ": " + duration.toFixed(2) + "ms"]), "log:time")
            delete timers[label]
          }
        },
        timeLog: function(label = 'default', ...args){
          if (timers[label]) {
            const duration = performance.now() - timers[label]
            pushToConsole(serialize([label + ": " + duration.toFixed(2) + "ms"].concat(args)), "log:time")
          }
        },
        assert: function(condition, ...args){
          if (!condition) {
            pushToConsole(serialize(["Assertion failed:", ...args]), "log:assert")
          }
        },
        clear: function(){
          pushToConsole("clear", "system")
        }
      }

      window.console = { ...window.console, ...console }
      return port1
    })(window)
  //# sourceURL=console-script.js
  </script>`
}
