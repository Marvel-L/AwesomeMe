// Only the two display choices are saved; storage may be disabled by the reader.
(() => {
  const menu = document.querySelector(".typesetter");
  if (!menu) return;
  for (const control of menu.querySelectorAll("select")) {
    const key = `awesomeme.type.${control.name}`;
    try {
      const saved = localStorage.getItem(key);
      if ([...control.options].some(option => option.value === saved)) control.value = saved;
    } catch { /* Use the default for this visit. */ }
    const apply = () => { document.documentElement.dataset[control.name] = control.value; };
    apply();
    control.addEventListener("change", () => {
      apply();
      try { localStorage.setItem(key, control.value); } catch { /* Session-only choice. */ }
    });
  }
  menu.hidden = false;
  document.addEventListener("pointerdown", event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  });
})();
