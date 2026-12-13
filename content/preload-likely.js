// ダッシュボードを開いた時点で、次に開きそうな科目ページをすぐ先に読み込んでおく（Chrome のみ）。
// マウスを重ねたときの先読み（content/preload-links.js）は、クリックする直前の 0.2〜1 秒しか先回りできない。
// 開く科目がだいたい決まっているなら、ダッシュボードを開いたときから読み込んでおけば、クリックしたときにはほぼ読み終わっている。
//
// 先に読み込む科目（重ならないように合わせて最大 4 つ）:
// - 時間割で、いま授業中の科目と、今日このあと最初にある授業の科目
// - この 30 日間によく開いた科目の上位 3 つ（2 回以上開いたものだけ）
//
// 科目ページは先に読み込んだだけでも Moodle に「開いた」と記録されるので、すべての科目ではなく数を絞る。
// 開いた回数はこのブラウザの中（chrome.storage.local）にだけ保存し、どこにも送らない。設定のバックアップにも入れない。
(() => {
    if (!HTMLScriptElement.supports?.("speculationrules")) return;

    const VISITS_KEY = "courseVisits";
    const DAY = 24 * 60 * 60 * 1000;
    const VISIT_WINDOW = 30 * DAY;
    const MAX_VISITS_PER_COURSE = 50;
    const MAX_FREQUENT = 3;
    const MIN_VISITS = 2;
    const MAX_PRELOAD = 4;

    const path = location.pathname;
    const isDashboard = path === "/my/" || path === "/my/index.php";
    const courseId = path === "/course/view.php" ? Number(new URLSearchParams(location.search).get("id")) : 0;
    // id=1 はサイトのトップページ
    const isCoursePage = Number.isInteger(courseId) && courseId > 1;
    if (!isDashboard && !isCoursePage) return;

    run().catch(() => {});

    async function run() {
        const settings = await WMP.getSettings();
        if (!settings.preloadLinks || !settings.preloadLikelyCourses) return;

        const now = Date.now();
        const { [VISITS_KEY]: stored } = await chrome.storage.local.get(VISITS_KEY);
        const visits = recentVisits(stored ?? {}, now);

        if (isCoursePage) {
            // 読み込み直しは「開いた」に数えない
            if (performance.getEntriesByType("navigation")[0]?.type === "reload") return;
            visits[courseId] = [...(visits[courseId] ?? []), now].slice(-MAX_VISITS_PER_COURSE);
            await chrome.storage.local.set({ [VISITS_KEY]: visits });
            return;
        }

        const ids = [...new Set([...timetableCourses(settings, new Date(now)), ...frequentCourses(visits)])].slice(0, MAX_PRELOAD);
        if (ids.length === 0) return;

        const script = document.createElement("script");
        script.type = "speculationrules";
        script.dataset.wmpPreloadLikely = "";
        script.textContent = JSON.stringify({
            prefetch: [
                {
                    source: "list",
                    urls: ids.map((id) => new URL(`/course/view.php?id=${id}`, location.origin).href),
                    // immediate: ルールを置いたらすぐ読み込む
                    eagerness: "immediate",
                },
            ],
        });
        (document.head ?? document.documentElement).append(script);
    }

    /** 30 日より前の記録を捨てる */
    function recentVisits(stored, now) {
        const result = {};
        for (const [id, times] of Object.entries(stored)) {
            const recent = (Array.isArray(times) ? times : []).filter((t) => now - t < VISIT_WINDOW);
            if (recent.length > 0) result[id] = recent;
        }
        return result;
    }

    /** いま授業中の科目と、今日このあと最初にある授業の科目 */
    function timetableCourses(settings, now) {
        const day = WMP.DAYS[now.getDay()];
        const year = WMP.getSchoolYear(now);
        const quarter = WMP.guessQuarter(now);
        const hidden = new Set(settings.timetableHiddenCourses ?? []);
        const today = [];
        for (const [id, slots] of Object.entries(settings.timetable ?? {})) {
            if (hidden.has(Number(id))) continue;
            for (const slot of slots ?? []) {
                if (slot.year === year && WMP.termContains(slot.term, quarter) && slot.day === day) today.push({ id: Number(id), slot });
            }
        }
        today.sort((a, b) => a.slot.from - b.slot.from);

        const { current, next } = WMP.currentPeriod(now);
        const result = [];
        const ongoing = current && today.find(({ slot }) => slot.from <= current && current <= slot.to);
        if (ongoing) result.push(ongoing.id);
        const from = current ? current + 1 : next;
        const upcoming = from && today.find(({ slot }) => slot.from >= from);
        if (upcoming) result.push(upcoming.id);
        return result;
    }

    /** この 30 日間によく開いた科目（回数が同じなら最近開いた方を先に） */
    function frequentCourses(visits) {
        return Object.entries(visits)
            .filter(([, times]) => times.length >= MIN_VISITS)
            .sort(([, a], [, b]) => b.length - a.length || b.at(-1) - a.at(-1))
            .slice(0, MAX_FREQUENT)
            .map(([id]) => Number(id));
    }
})();
