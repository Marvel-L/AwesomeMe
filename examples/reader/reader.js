(() => {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const frames = [
    {
      t: "0.0",
      title: "A 取得租约",
      body: "A 获得 3 秒租约和序号 41，准备把文档改成红版。",
      owner: "客户端 A",
      stored: "初稿",
      route: "客户端 A → 租约服务",
      path: "aLease",
      nodes: ["a", "lock"],
      actor: "a",
    },
    {
      t: "1.0",
      title: "读到初稿，A 暂停",
      body: "存储把初稿返回给 A。A 准备好红版，但在发出写请求前暂停。",
      owner: "客户端 A",
      stored: "初稿",
      route: "文档存储 → 客户端 A",
      path: "readA",
      nodes: ["db", "a"],
      actor: "a",
    },
    {
      t: "3.0",
      title: "租约到期",
      body: "租约服务释放 A 的持有权。没有消息发给暂停中的 A，它的旧请求仍在。",
      owner: "无人持有",
      stored: "初稿",
      route: "租约服务内部计时 · 本步没有网络消息",
      nodes: ["lock"],
      actor: "clock",
    },
    {
      t: "3.1",
      title: "B 接手租约",
      body: "B 取得下一份租约，序号递增到 42。A 尚未恢复。",
      owner: "客户端 B",
      stored: "初稿",
      route: "客户端 B → 租约服务",
      path: "bLease",
      nodes: ["b", "lock"],
      actor: "b",
    },
    {
      t: "3.2",
      title: "B 的蓝版先写入",
      body: "B 将蓝版提交给存储端。此时 A 的红版仍未到达。",
      owner: "客户端 B",
      stored: "蓝版 · 来自 B",
      route: "客户端 B → 文档存储",
      path: "bStore",
      nodes: ["b", "db"],
      actor: "b",
    },
    {
      t: "4.0",
      title: "迟到的红版覆盖蓝版",
      body: "A 恢复并提交红版。存储端没有比较序号，接受了后到的旧请求。",
      owner: "客户端 B",
      stored: "红版 · 来自 A",
      route: "客户端 A → 文档存储 · 接受旧写入",
      path: "aStore",
      nodes: ["a", "db"],
      actor: "a",
    },
  ];
  const fenced = {
    4: { body: "存储端在写入蓝版的同一次更新中，记下当前已接受的序号 42。" },
    5: {
      title: "旧序号被拒绝",
      body: "A 提交序号 41，小于存储端已记录的 42。这次写入被拒绝，蓝版保留。",
      stored: "蓝版 · 来自 B",
      route: "客户端 A → 文档存储 · 拒绝旧写入",
    },
  };
  const colors = { a: "#b4472e", b: "#31668c", clock: "#627447" };
  const xs = [100, 168, 251, 325, 404, 480];
  const active = $("#active-path"),
    packet = $("#packet"),
    slider = $("#scrub");
  const play = $("#play"),
    panel = $(".workbench");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const duration = 2200;
  let index = 0,
    mode = "lease",
    elapsed = 0,
    playing = false,
    last = null,
    raf = 0,
    distance = 0;

  function showPacket() {
    if (!distance) return;
    const fraction = reduced.matches
      ? 1
      : Math.min(1, Math.max(0, elapsed / (duration * 0.72)));
    const point = active.getPointAtLength(distance * fraction);
    packet.setAttribute("transform", `translate(${point.x} ${point.y})`);
  }
  function showPlay() {
    play
      .querySelector("use")
      .setAttribute("href", playing ? "#i-pause" : "#i-play");
    play.querySelector("span").textContent = playing
      ? "暂停"
      : index === frames.length - 1 && elapsed >= duration
        ? "重播"
        : "播放";
    play.setAttribute("aria-label", `${play.textContent.trim()}实验`);
  }
  function render() {
    const frame = {
      ...frames[index],
      ...(mode === "fenced" ? fenced[index] : {}),
    };
    const tint = colors[frame.actor];
    panel.style.setProperty("--tint", tint);
    $("#clock").textContent = `T + ${frame.t} s`;
    $("#counter").textContent = String(index + 1).padStart(2, "0");
    $("#event-title").textContent = frame.title;
    $("#event-body").textContent = frame.body;
    $("#owner").textContent = frame.owner;
    $("#stored").textContent = frame.stored;
    $("#route").textContent = frame.route;
    $("#map-desc").textContent = `${frame.route}。${frame.body}`;
    $("#plate-cursor").setAttribute("transform", `translate(${xs[index]} 0)`);
    slider.value = index;
    slider.setAttribute("aria-valuetext", `第 ${index + 1} 步：${frame.title}`);
    $("#prev").disabled = index === 0;
    $("#next").disabled = index === frames.length - 1;
    for (const node of document.querySelectorAll(".svg-node"))
      node.classList.toggle(
        "is-active",
        frame.nodes.includes(node.id.slice(5)),
      );
    for (const button of document.querySelectorAll("[data-mode]"))
      button.setAttribute("aria-pressed", button.dataset.mode === mode);
    active.style.display = frame.path ? "" : "none";
    packet.style.display = frame.path ? "" : "none";
    distance = 0;
    if (frame.path) {
      const d =
        frame.path === "readA"
          ? "M548 78 V59 Q548 39 528 39 H156"
          : $(`#${frame.path}`).getAttribute("d");
      active.setAttribute("d", d);
      active.style.stroke = tint;
      $("#arrowTintPath").setAttribute("fill", tint);
      packet.firstElementChild.setAttribute("stroke", tint);
      packet.lastElementChild.setAttribute("fill", tint);
      distance = active.getTotalLength();
      showPacket();
    }
    showPlay();
  }
  function stop() {
    cancelAnimationFrame(raf);
    playing = false;
    last = null;
    showPlay();
  }
  function tick(now) {
    if (!playing) return;
    if (last !== null) elapsed += now - last;
    last = now;
    if (elapsed >= duration) {
      if (index === frames.length - 1) {
        elapsed = duration;
        showPacket();
        stop();
        return;
      }
      index++;
      elapsed = 0;
      render();
    } else showPacket();
    raf = requestAnimationFrame(tick);
  }
  function start() {
    if (playing) return;
    if (index === frames.length - 1 && elapsed >= duration) {
      index = 0;
      elapsed = 0;
    }
    playing = true;
    last = null;
    render();
    raf = requestAnimationFrame(tick);
  }
  function seek(i) {
    stop();
    index = Math.max(0, Math.min(frames.length - 1, i));
    elapsed = index === frames.length - 1 ? duration : 0;
    render();
  }
  play.addEventListener("click", () => (playing ? stop() : start()));
  $("#launch").addEventListener("click", () => {
    seek(0);
    start();
  });
  $("#prev").addEventListener("click", () => seek(index - 1));
  $("#next").addEventListener("click", () => seek(index + 1));
  slider.addEventListener("input", () => seek(slider.valueAsNumber));
  for (const button of document.querySelectorAll("[data-mode]"))
    button.addEventListener("click", () => {
      stop();
      mode = button.dataset.mode;
      render();
    });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  render();

  const dialog = $("#lightbox"),
    stage = $("#light-stage"),
    note = $("#image-note"),
    pick = $("#pick-image");
  let uploadURL = "",
    uploadName = "",
    imageRequest = 0;
  function chartURL() {
    const chart = $("#plate-chart").cloneNode(true);
    chart.removeAttribute("class");
    chart.removeAttribute("id");
    chart.removeAttribute("style");
    chart.setAttribute("width", "1120");
    chart.setAttribute("height", "640");
    return (
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(new XMLSerializer().serializeToString(chart))
    );
  }
  function refreshPlate() {
    const title = uploadName || "租约交接时序";
    $("#plate-name").textContent = title;
    $(".plate-hit").setAttribute("aria-label", `放大图版：${title}`);
    $("#light-title").textContent = `FIG. 01　${title}`;
    $("#original").hidden = !uploadURL;
    $("#save-plate").hidden = Boolean(uploadURL);
    const img = new Image();
    img.alt = title;
    img.src = uploadURL || chartURL();
    stage.replaceChildren(img);
    $("#plate-chart").style.display = uploadURL ? "none" : "";
    $(".cover-upload")?.remove();
    if (uploadURL) {
      const preview = new Image();
      preview.className = "cover cover-upload";
      preview.alt = title;
      preview.src = uploadURL;
      $(".plate-hit").prepend(preview);
    }
  }
  for (const trigger of document.querySelectorAll("[data-plate]")) {
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      stop();
      refreshPlate();
      dialog.showModal();
      $("#close-image").focus();
    });
  }
  $("#close-image").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      dialog.close();
  });
  async function useFile(file) {
    const request = ++imageRequest;
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
        file.type,
      ) ||
      file.size > 12 * 1024 * 1024
    ) {
      note.textContent = "请选择不超过 12 MB 的 PNG、JPEG、WebP 或 GIF 图片。";
      return;
    }
    const url = URL.createObjectURL(file),
      test = new Image();
    test.src = url;
    try {
      await test.decode();
    } catch {
      URL.revokeObjectURL(url);
      note.textContent = "这张图片无法读取，请换一张。";
      return;
    }
    if (request !== imageRequest) {
      URL.revokeObjectURL(url);
      return;
    }
    const previous = uploadURL;
    uploadURL = url;
    uploadName = file.name || "粘贴的截图";
    refreshPlate();
    if (previous) URL.revokeObjectURL(previous);
    note.textContent = `${test.naturalWidth} × ${test.naturalHeight} px · 已替换文中图版，仅本次预览可见。`;
  }
  pick.addEventListener("change", () => {
    useFile(pick.files?.[0]);
    pick.value = "";
  });
  dialog.addEventListener("paste", (e) => {
    const file = Array.from(e.clipboardData?.files || []).find((f) =>
      f.type.startsWith("image/"),
    );
    if (file) {
      e.preventDefault();
      useFile(file);
    }
  });
  $("#original").addEventListener("click", () => {
    ++imageRequest;
    const previous = uploadURL;
    uploadURL = "";
    uploadName = "";
    refreshPlate();
    if (previous) URL.revokeObjectURL(previous);
    note.textContent = "已恢复租约交接时序图。";
  });
  $("#save-plate").addEventListener("click", async () => {
    const img = new Image();
    img.src = chartURL();
    try {
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 1680;
      canvas.height = 960;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const link = document.createElement("a");
      link.download = "lease-handoff.png";
      link.href = canvas.toDataURL("image/png");
      link.click();
      note.textContent = "已生成 1680 × 960 的 PNG 图版。";
    } catch {
      note.textContent = "未能导出图版，可在大图上使用浏览器的保存图片功能。";
    }
  });
  function scrollProgress() {
    const range = document.documentElement.scrollHeight - innerHeight;
    $(".read-progress").style.transform =
      `scaleX(${range > 0 ? Math.max(0, Math.min(1, scrollY / range)) : 0})`;
  }
  addEventListener("scroll", scrollProgress, { passive: true });
  scrollProgress();
})();
