// Waseda Moodle の全ページで最初に動くスクリプト。設定を読んで各機能を起動する。
(async () => {
    const WMP = globalThis.WMP;
    const settings = await WMP.getSettings();

    WMP.initFeatures(settings);

    const isNewDesign = settings.design === "new";
    // 設定を旧デザインに戻した直後は、新デザインの目印を付けるスクリプトの登録がまだ残っていることがあるので外す
    if (!isNewDesign) {
        document.documentElement.classList.remove("wmp-new", "wmp-has-rail", "wmp-rail-collapsed");
        delete document.documentElement.dataset.wmpDesign;
    }
    const path = location.pathname;

    // ログイン画面: 自動ログインを使える状態でなければ、設定する入口を出す（Microsoft の画面が出ないとチェックボックスを見られないため）
    if (path === "/login/index.php") WMP.initLoginHint(settings).catch(() => {});

    // 締切に出る活動のページ（提出した後の画面を含む）を開いたら、締切を取り直してもらう。
    // 受験中・入力中の画面では取り直さない（提出の前に取った古い結果で、提出した後の取り直しがまとめられてしまうため）
    const activity = path.match(/^\/mod\/(assign|quiz|questionnaire|feedback|choice|lesson|workshop|h5pactivity|scorm|forum|data)\/[^/]+\.php$/);
    const answering = /^\/mod\/quiz\/(attempt|summary)\.php$/.test(path) || new URLSearchParams(location.search).get("action") === "editsubmission";
    if (activity && !answering && settings.timelineEnabled) WMP.send("activityVisited").catch(() => {});

    // 新デザイン: 上のタブの代わりに左のメニューと検索を置く（全ページ）
    if (isNewDesign) {
        try {
            WMP.initNewShell(settings);
        } catch (e) {
            // メニューを出せなくても、上のタブは隠していないのでそのまま使える
            document.documentElement.classList.remove("wmp-has-rail");
            console.error("Waseda Moodle Plus: 左のメニューを出せませんでした", e);
        }
    }

    if (path === "/my/" || path === "/my/index.php") {
        WMP.initDashboard(settings);
        // 新デザインでは、時間割と課題一覧の上に「今日」をまとめる（initDashboard が置いた欄の前に入れる）
        if (isNewDesign) WMP.initNewHome(settings);
    }
    if (!isNewDesign) return;

    if (path === "/" || path === "/index.php") WMP.initNewSiteHome(settings);
    if (path === "/my/courses.php") WMP.initNewMyCourses(settings);
    if (path === "/calendar/view.php") WMP.initNewCalendar(settings);
    if (path === "/course/view.php") WMP.initNewCourse(settings);
    // フォルダの中身を、点線の木ではなくファイルの一覧で出す（フォルダのページと、中身をコースのページに出しているフォルダ）
    if (["/mod/folder/view.php", "/course/view.php", "/course/section.php"].includes(path)) WMP.initNewFolder();
    // パンくずのカテゴリーは押しても空のページに行くだけなので文字にし、カテゴリーのページには案内を出す
    WMP.initNewCategoryLinks();
    if (path === "/course/index.php") WMP.initNewCategory(settings);
    // パンくずなどから1回分のページ（section.php）を開いたときは、目次・検索・絞り込みのあるコースのページの
    // その回へ移る（section.php には新デザインの目次などを付けていないため）。編集モードの先生には何もしない
    if (path === "/course/section.php" && !document.body.classList.contains("editing")) {
        const course = document.body.className.match(/\bcourse-(\d+)\b/)?.[1];
        const section = document.querySelector('#region-main li.section[id^="section-"], #region-main [data-for="section"][id^="section-"]');
        if (course && course !== "1" && section) location.replace(`/course/view.php?id=${course}#${section.id}`);
    }
})();
