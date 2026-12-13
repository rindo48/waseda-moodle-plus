// 「小さな不便も直します」の4枚のカードを、実際の動きに合わせて小さく動かす。
// 画面に入っている間だけ動かし、動きを減らす設定の人には止まった絵（HTML そのまま）を見せる。
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduce.matches) return;
  const wait = (ms, run) => new Promise((ok, ng) => { const t = setTimeout(ok, ms); run.timers.push(t); if (run.stopped) ng(); });

  // 一つのカードの動き。run.stopped になったら途中でやめる。
  const demos = {
    // 小テスト: 問題がスクロールしても、右下の残り時間は動かずに減っていく
    async quiz(pc, run) {
      const b = pc.querySelector(".pc__timer b");
      let s = 4 * 60 + 37;
      for (;;) {
        await wait(1000, run);
        s = s > 0 ? s - 1 : 4 * 60 + 37;
        b.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
      }
    },
    // Ctrl+K: キーを押す → 文字を打つ → 候補が出る → 選んで移る
    async search(pc, run) {
      const box = pc.querySelector(".pc__search");
      const text = box.querySelector(".pc__typed");
      const kbd = pc.querySelector(".pc__kbd");
      const hits = [...pc.querySelectorAll(".pc__hit")];
      const steps = box.dataset.steps.split("|");
      for (;;) {
        pc.classList.add("is-empty");
        text.textContent = "";
        hits.forEach((h) => h.classList.remove("is-on", "is-shown", "is-go"));
        await wait(700, run);
        kbd.classList.add("is-press");
        await wait(220, run);
        kbd.classList.remove("is-press");
        pc.classList.remove("is-empty");
        await wait(380, run);
        for (const s of steps) { text.textContent = s; await wait(200, run); }
        for (const h of hits) { h.classList.add("is-shown"); await wait(110, run); }
        hits[0].classList.add("is-on");
        await wait(1100, run);
        hits[0].classList.remove("is-on"); hits[1].classList.add("is-on");
        await wait(1100, run);
        hits[1].classList.remove("is-on"); hits[0].classList.add("is-on");
        await wait(500, run);
        hits[0].classList.add("is-go");
        await wait(1800, run);
      }
    },
    // フォルダ: ファイルが並び、名前にカーソルを合わせると「別のタブで開く」
    async files(pc, run) {
      const rows = [...pc.querySelectorAll(".pc__file")];
      for (;;) {
        rows.forEach((r) => r.classList.remove("is-shown", "is-hover"));
        await wait(500, run);
        for (const r of rows) { r.classList.add("is-shown"); await wait(120, run); }
        await wait(500, run);
        for (const r of rows.slice(0, 3)) {
          r.classList.add("is-hover");
          await wait(1100, run);
          r.classList.remove("is-hover");
        }
        await wait(900, run);
      }
    },
    // 提出: 提出を押す → 確認中 → ログインが切れていれば、送る前に知らせる
    async submit(pc, run) {
      const btn = pc.querySelector(".pc__submit");
      const label = btn.textContent;
      for (;;) {
        pc.classList.remove("is-dialog");
        btn.classList.remove("is-press", "is-busy");
        btn.textContent = label;
        await wait(1600, run);
        btn.classList.add("is-press");
        await wait(160, run);
        btn.classList.remove("is-press");
        btn.classList.add("is-busy");
        btn.textContent = btn.dataset.busy;
        await wait(900, run);
        btn.classList.remove("is-busy");
        btn.textContent = label;
        pc.classList.add("is-dialog");
        await wait(3400, run);
      }
    },
  };

  const runs = new Map();
  const start = (pc) => {
    if (runs.has(pc)) return;
    const run = { stopped: false, timers: [] };
    runs.set(pc, run);
    pc.classList.add("is-live");
    demos[pc.dataset.demo](pc, run).catch(() => {});
  };
  const stop = (pc) => {
    const run = runs.get(pc);
    if (!run) return;
    run.stopped = true;
    run.timers.forEach(clearTimeout);
    runs.delete(pc);
  };

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) (e.isIntersecting ? start : stop)(e.target);
  }, { threshold: 0.35 });
  document.querySelectorAll(".pc[data-demo]").forEach((pc) => { if (demos[pc.dataset.demo]) io.observe(pc); });
  reduce.addEventListener("change", () => { if (reduce.matches) { io.disconnect(); [...runs.keys()].forEach(stop); } });
})();
