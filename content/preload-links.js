// リンクにマウスを重ねたら（またはタップし始めたら）、そのページを先に読み込んでおく。
// Moodle はページを返すまでに 1〜3 秒かかるので、クリックするまでの間に読み込みを始めておくと、開くのが速くなる。
//
// Chrome の Speculation Rules（先読み）を使う。ページの JavaScript は動かさず HTML を取ってくるだけ（prefetch）。
// Firefox は対応していないので何もしない。Chrome の「ページをプリロードする」設定がオフのときも、Chrome が何もしない。
//
// 先に開くだけで記録が残ったり状態が変わったりするページは読み込まない:
// - 活動（/mod/…）は開くと「閲覧した」になり、「見たら完了」の活動が完了になってしまう。ファイルはダウンロードが始まる
// - sesskey 付きの URL（ログアウト・編集・削除など）は操作そのもの
// そのため、見るだけのページ（ダッシュボード・科目・カレンダー・成績）だけを対象にする。
(() => {
    if (!HTMLScriptElement.supports?.("speculationrules")) return;
    if (document.querySelector("script[data-wmp-preload]")) return;

    const SAFE_PAGES = [
        "/my/",
        "/my/index.php",
        "/my/courses.php",
        "/course/view.php",
        "/course/section.php",
        "/course/index.php",
        "/calendar/view.php",
        "/grade/report/overview/index.php",
        "/grade/report/user/index.php",
    ];

    const rules = {
        prefetch: [
            {
                source: "document",
                where: {
                    and: [
                        // 文字列の URL パターンは、書いていない ? 以降（検索部分）は何でもよい扱い。
                        // パスを省くと今のページのパスを引き継ぐので、sesskey の除外は /* から書く
                        { href_matches: SAFE_PAGES },
                        { not: { href_matches: "/*\\?*sesskey=*" } },
                        { not: { selector_matches: "[download], [target=_blank], [data-wmp-no-preload]" } },
                    ],
                },
                // moderate: マウスを 200 ミリ秒ほど重ねるか、押し始めたときに読み込む（すべてのリンクを先に読むわけではない）
                eagerness: "moderate",
            },
        ],
    };

    const script = document.createElement("script");
    script.type = "speculationrules";
    script.dataset.wmpPreload = "";
    script.textContent = JSON.stringify(rules);
    (document.head ?? document.documentElement).append(script);
})();
