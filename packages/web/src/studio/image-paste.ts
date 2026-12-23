/** The studio supplies the same upload callback used by the file picker and drop target. */
export function bindImagePaste(editor: HTMLElement, onImages: (files: File[]) => void) {
  const paste = (event: ClipboardEvent) => {
    const files = Array.from(event.clipboardData?.files ?? [])
      .filter(file => file.type.startsWith('image/'))
    if (files.length === 0) return

    event.preventDefault()
    onImages(files)
  }

  editor.addEventListener('paste', paste)
  return () => editor.removeEventListener('paste', paste)
}
