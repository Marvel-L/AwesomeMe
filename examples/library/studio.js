(() => {
  const fold = document.querySelector(".nav-fold");
  if (fold && matchMedia("(max-width:580px)").matches) fold.open = false;

  const frame = document.querySelector(".embedded iframe");
  if (frame) {
    const resize = () => {
      const lab = frame.contentDocument?.querySelector("#lab");
      if (!lab) return;
      new ResizeObserver(() => {
        frame.style.height = `${Math.ceil(lab.getBoundingClientRect().height) + 4}px`;
      }).observe(lab);
    };
    frame.addEventListener("load", resize);
    if (frame.contentDocument?.readyState === "complete") resize();
  }
  const form = document.querySelector("#draft");
  if (!form) return;
  const actionURL = new URL(form.getAttribute("action"), location.href);
  const status = document.querySelector("#status"),
    revision = form.elements.rev;
  const saveButton = document.querySelector("#save"),
    reviewButton = document.querySelector("#review");
  let generation = 0,
    saved = 0,
    timer,
    active,
    conflict = false,
    reviewing = false;
  const message = (s, error = false) => {
    status.textContent = s;
    status.dataset.state = error ? "error" : "";
  };

  // Serialize requests: a later edit must use the revision returned by the previous save.
  async function savePending() {
    if (conflict) throw Error("conflict");
    while (generation !== saved) {
      const snapshot = generation,
        params = new URLSearchParams(new FormData(form));
      params.set("action", "save");
      message("正在保存到服务器…");
      const res = await fetch(actionURL, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: params,
      });
      if (!res.ok) {
        if (res.status === 409) {
          conflict = true;
          document.querySelector("#resolve").hidden = false;
          saveButton.disabled = reviewButton.disabled = true;
        }
        throw Error(
          res.status === 409
            ? "版本冲突：输入仍在本页，请对照服务器最新草稿。"
            : "保存失败，输入仍在本页，可再次保存。",
        );
      }
      const { revision: v } = await res.json();
      revision.value = v;
      document.querySelector("#revision").textContent = `v${v}`;
      saved = snapshot;
      message(
        saved === generation ? "草稿已保存到服务器" : "有新修改，等待保存…",
      );
    }
  }
  function flush() {
    clearTimeout(timer);
    if (!active) {
      active = savePending()
        .catch((e) => {
          message(e.message || "网络异常，输入仍在本页。", true);
          throw e;
        })
        .finally(() => {
          active = null;
        });
    }
    return active;
  }
  form.addEventListener("input", () => {
    generation++;
    if (conflict) return;
    message("有新修改，等待保存…");
    clearTimeout(timer);
    timer = setTimeout(() => flush().catch(() => {}), 800);
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (reviewing || conflict) return;
    const review = e.submitter === reviewButton;
    reviewing = review;
    try {
      await flush();
      if (review) {
        const url = new URL(actionURL);
        url.pathname = url.pathname.replace("/studio/", "/review/");
        url.searchParams.set("v", revision.value);
        location.assign(url);
      } else message("草稿已保存到服务器");
    } catch {
      /* flush retains the edited values and explains the failure. */
    } finally {
      reviewing = false;
    }
  });
  form.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      form.requestSubmit(saveButton);
    }
  });
  addEventListener("beforeunload", (e) => {
    if (generation !== saved) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
})();
