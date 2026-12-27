const isValidIdentifier = (key) => /^[a-zA-Z_$][0-9a-zA-Z_$]*$/.test(key)

const escapeHtml = (unsafe) => {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export const formatTable = (data) => {
  if (!data || typeof data !== 'object') {
    return formatValue(data)
  }

  if (Array.isArray(data)) {
    if (data.length === 0) return '[]'

    const firstItem = data[0]
    if (typeof firstItem === 'object' && firstItem !== null && !Array.isArray(firstItem)) {
      const keys = Object.keys(firstItem)
      let table = '<div class="console-table">'
      table += '<table><thead><tr><th>(index)</th>'
      keys.forEach(key => {
        table += `<th>${escapeHtml(key)}</th>`
      })
      table += '</tr></thead><tbody>'

      data.forEach((item, index) => {
        table += `<tr><td>${index}</td>`
        keys.forEach(key => {
          const value = item?.[key]
          table += `<td>${formatValue(value)}</td>`
        })
        table += '</tr>'
      })

      table += '</tbody></table></div>'
      return table
    }

    let table = '<div class="console-table"><table><thead><tr><th>(index)</th><th>Value</th></tr></thead><tbody>'
    data.forEach((item, index) => {
      table += `<tr><td>${index}</td><td>${formatValue(item)}</td></tr>`
    })
    table += '</tbody></table></div>'
    return table
  }

  const keys = Object.keys(data)
  if (keys.length === 0) return '{}'

  let table = '<div class="console-table"><table><thead><tr><th>(index)</th><th>Value</th></tr></thead><tbody>'
  keys.forEach(key => {
    table += `<tr><td>${escapeHtml(key)}</td><td>${formatValue(data[key])}</td></tr>`
  })
  table += '</tbody></table></div>'
  return table
}

export const formatValue = (value, indentLevel = 0, seen = new WeakSet()) => {
  if (indentLevel > 20) return '…'
  if (value !== null && typeof value === 'object') {
    if (seen.has(value)) return '<span>[Circular]</span>'
    seen.add(value)
  }
  const nested = item => formatValue(item, indentLevel + 1, seen)
  const indent = '  '.repeat(indentLevel)

  if (value === null) {
    return '<span class="console-null">null</span>'
  }

  if (value === undefined) {
    return '<span class="console-undefined">undefined</span>'
  }

  if (typeof value === 'string') {
    return `<span class="console-string">"${escapeHtml(value)}"</span>`
  }

  if (typeof value === 'number') {
    return `<span class="console-number">${value}</span>`
  }

  if (typeof value === 'bigint') {
    return `<span class="console-number">${value}</span>`
  }

  if (typeof value === 'boolean') {
    return `<span class="console-boolean">${value}</span>`
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]'

    let result = '[\n'

    value.forEach((item, index) => {
      result += `${indent}  ${nested(item)}`
      if (index < value.length - 1) result += ','
      result += '\n'
    })

    result += `${indent}]`
    return result
  }

  if (typeof value === 'object') {
    if (value.type === 'function' && typeof value.content === 'string') {
      const fnContent = escapeHtml(value.content)
      const startOfBody = fnContent.indexOf('{')

      const isAsync = value.async
      const isGenerator = value.generator

      let className = 'console-fn'
      if (isAsync) {
        className += ' console-async-fn'
      }
      if (isGenerator) {
        className += ' console-generator-fn'
      }

      let signature
      if (startOfBody === -1) {
        signature = fnContent.trim()
      } else {
        signature = fnContent.substring(0, startOfBody).trim()
      }

      signature = signature
        .replace(/^async\s+/, '')
        .replace(/^function\s*\*\s*/, '')
        .replace(/^function\s*/, '')
        .trim()

      let functionBody
      if (startOfBody === -1) {
        functionBody = ''
      } else {
        const bodyContent = fnContent.substring(startOfBody + 1, fnContent.lastIndexOf('}'))
        const compressedBody = bodyContent.trim().length > 0 ? '...' : ''
        functionBody = ` {${compressedBody}}`
      }

      return `<span class="${className}">${signature}${functionBody}</span>`
    }

    if (value && value.type === 'circular') {
      return '<span>[Circular]</span>'
    }

    if (value.type === 'regexp' && typeof value.value === 'string') {
      return `<span class="console-regexp">${escapeHtml(value.value)}</span>`
    }

    if (value.type === 'unknown' && typeof value.value === 'string') {
      return `<span>${escapeHtml(value.value)}</span>`
    }

    if (value.type === 'date' && typeof value.value === 'string') {
      const isoString = value.value
      const cleanedString = isoString
        .replace('T', ' ')
        .replace(/\.\d{3}Z$/, '')

      return `<span class="console-date">${escapeHtml(cleanedString)}</span>`
    }

    if (value.type === 'set' && Array.isArray(value.values)) {
      const short = `Set(${value.values.length})`

      if (value.values.length === 0) return `<span>${short} {}</span>`

      let result = `<span>${short} {\n`

      value.values.forEach((v, index) => {
        result += `${indent}  ${nested(v)}`
        if (index < value.values.length - 1) result += ','
        result += '\n'
      })

      result += `${indent}}</span>`
      return result
    }

    const isSymbolKey = (k) => typeof k === 'string' && k.startsWith('Symbol(') && k.endsWith(')')

    const formatKey = (key) => {
      if (typeof key !== 'string') return nested(key)
      return (isValidIdentifier(key) || isSymbolKey(key))
        ? `<span class="console-key">${escapeHtml(key)}</span>`
        : `<span class="console-string">"${escapeHtml(key)}"</span>`
    }

    if (value.type === 'map' && Array.isArray(value.entries) && value.entries.every(Array.isArray)) {
      const short = `Map(${value.entries.length})`
      if (value.entries.length === 0) return `<span>${short} {}</span>`

      let result = `<span>${short} {\n`

      value.entries.forEach(([k, v], index) => {
        const keyFormatted = formatKey(k)
        const valueFormatted = nested(v)

        result += `${indent}  ${keyFormatted} => ${valueFormatted}`

        if (index < value.entries.length - 1) result += ','
        result += '\n'
      })

      result += `${indent}}</span>`
      return result
    }

    const keys = Object.keys(value)
    if (keys.length === 0) return '{}'

    let result = '{\n'

    keys.forEach((key, index) => {
      const renderedKey = formatKey(key)

      result += `${indent}  ${renderedKey}: ${nested(value[key])}`

      if (index < keys.length - 1) result += ','
      result += '\n'
    })

    result += `${indent}}`
    return result
  }

  return escapeHtml(String(value))
}
