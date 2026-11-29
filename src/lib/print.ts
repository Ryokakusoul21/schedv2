/** Print a prepared document in isolation, with image readiness and focus restoration. */
export async function printDocument(source: Document) {
  const opener = document.activeElement as HTMLElement | null
  const frame = document.createElement('iframe')
  frame.title = 'Room QR print preview'
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;width:1px;height:1px;right:0;bottom:0;border:0;'
  document.body.appendChild(frame)
  try {
    const doc = frame.contentDocument, win = frame.contentWindow
    if (!doc || !win) throw new Error('Print preview could not open. Please try again.')
    doc.head.replaceChildren(...Array.from(source.head.childNodes, node => doc.importNode(node, true)))
    doc.body.replaceChildren(...Array.from(source.body.childNodes, node => doc.importNode(node, true)))
    doc.documentElement.lang = source.documentElement.lang || 'en'
    await Promise.all(Array.from(doc.images, img => img.decode()))
    const cleanup = () => { frame.remove(); opener?.focus() }
    win.addEventListener('afterprint', cleanup, { once: true })
    win.focus(); win.print()
    opener?.focus()
    // Some browsers omit afterprint when a print dialog is cancelled.
    setTimeout(cleanup, 120_000)
  } catch (e) {
    frame.remove(); opener?.focus(); throw e
  }
}

/** Print a single room sign, without including the application or edit controls. */
export async function printRoomQr({ image, code, name, shortCode }: { image: string; code: string; name: string; shortCode: string }) {
  const doc = document.implementation.createHTMLDocument(code)
  const style = doc.createElement('style')
  style.textContent = '@page{size:A5;margin:15mm}body{font-family:Arial,sans-serif;color:#152238;text-align:center;margin:0}h1{font-size:32px;margin:24px 0 8px;overflow-wrap:anywhere}p{font-size:16px;line-height:1.5;overflow-wrap:anywhere}img{display:block;width:75mm;max-width:100%;height:auto;margin:24px auto}strong{font-size:24px;letter-spacing:4px}'
  doc.head.append(style)
  const text = (tag: string, value: string) => { const el = doc.createElement(tag); el.textContent = value; doc.body.append(el) }
  text('h1', code); text('p', name)
  const img = doc.createElement('img'); img.src = image; img.alt = `QR code for ${code}`; doc.body.append(img)
  text('p', 'Scan to view room availability'); text('p', 'Or enter this room code:'); text('strong', shortCode)
  await printDocument(doc)
}
