/** Scrub a deterministic sequence; a renderer may draw the same frame in SVG or WebGL. */
export function bindTimeline<T>(
  slider: HTMLInputElement,
  frames: readonly T[],
  draw: (frame: T, index: number) => void,
) {
  slider.type = 'range'
  slider.min = '0'
  slider.max = String(Math.max(0, frames.length - 1))
  slider.step = '1'
  slider.value = '0'
  slider.disabled = frames.length < 2

  const render = () => {
    if (frames.length === 0) return
    const index = slider.valueAsNumber
    draw(frames[index], index)
  }

  render()
  slider.addEventListener('input', render)
  return () => slider.removeEventListener('input', render)
}
