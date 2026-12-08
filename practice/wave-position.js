(() => {
  const picker = document.getElementById('waveColour');
  const strip = picker.parentElement;
  const key = 'atomicforge.wavePosition.' + document.title;
  const inset = 5;
  const clamp = value => Math.max(0, Math.min(1, value));
  let position = 1;
  try {
    const saved = localStorage.getItem(key);
    if (saved !== null && saved.trim() && Number.isFinite(Number(saved))) position = clamp(Number(saved));
  } catch {}

  // A separate hit target lets a tap open the native colour picker on release,
  // including on browsers that would otherwise open it as soon as a drag starts.
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.title = 'Click for colour. Drag left for a taller wave or right for a smaller wave.';
  handle.setAttribute('aria-label', handle.title + ' Use the left and right arrows to adjust.');
  handle.style.cssText = 'position:absolute;top:50%;bottom:auto;right:auto;margin:0;padding:0;min-width:0;min-height:0;border:0;background:transparent;box-shadow:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:grab;';
  picker.tabIndex = -1;
  picker.style.pointerEvents = 'none';
  picker.after(handle);

  function place(value) {
    position = clamp(value);
    const left = 'calc(' + position * 100 + '% + ' + (1 - position * 2) * inset + 'px)';
    const transform = 'translate(' + (-100 * position) + '%, -50%)';
    for (const node of [picker, handle]) {
      node.style.right = 'auto';
      node.style.left = left;
      node.style.transform = transform;
    }
    picker.waveDepth = 1 - position;
    picker.dispatchEvent(new Event('waveposition'));
  }

  function sizeHandle() {
    handle.style.width = picker.offsetWidth + 'px';
    handle.style.height = picker.offsetHeight + 'px';
  }
  sizeHandle();
  new ResizeObserver(sizeHandle).observe(picker);
  place(position);

  function save() {
    try { localStorage.setItem(key, String(position)); } catch {}
  }

  let drag = null;
  let suppressClick = false;
  handle.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    drag = {id:event.pointerId, startX:event.clientX, startPosition:position, moved:false};
    handle.setPointerCapture(event.pointerId);
    handle.style.cursor = 'grabbing';
  };
  function move(event) {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) < 4) return;
    drag.moved = true;
    const travel = Math.max(1, strip.clientWidth - picker.offsetWidth - 2 * inset);
    place(drag.startPosition + dx / travel);
  }
  handle.onpointermove = move;
  handle.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    move(event);
    suppressClick = drag.moved;
    if (drag.moved) save();
    drag = null;
    handle.style.cursor = 'grab';
  };
  handle.onpointercancel = handle.onlostpointercapture = () => {
    if (drag) place(drag.startPosition);
    drag = null;
    handle.style.cursor = 'grab';
  };
  handle.oncontextmenu = event => event.preventDefault();
  handle.onclick = event => {
    if (suppressClick && event.detail !== 0) { suppressClick = false; return; }
    if (picker.showPicker) {
      try { picker.showPicker(); return; } catch {}
    }
    picker.click();
  };
  handle.onkeydown = event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    place(position + (event.key === 'ArrowLeft' ? -.05 : .05));
    save();
  };
})();
