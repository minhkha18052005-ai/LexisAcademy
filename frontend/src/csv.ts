export function serializeCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
) {
  const csvCell = (value: string | number | null | undefined) => {
    const text = String(value ?? '')
    const safeText = /^\s*[=+\-@]/.test(text)
      ? `'${text}`
      : text

    return `"${safeText.replace(/"/g, '""')}"`
  }

  return `\uFEFF${[headers, ...rows]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n')}`
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
) {
  const content = serializeCsv(headers, rows)
  const url = URL.createObjectURL(
    new Blob([content], { type: 'text/csv;charset=utf-8' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
