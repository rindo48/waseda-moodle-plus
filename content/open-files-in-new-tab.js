// 「ファイルをブラウザで開く」: Moodle のファイル（PDF など）へのリンクを、別のタブで開く。
// ダウンロードせずに表示するのは rules/view-in-browser.json の役目で、ここはタブを分けるだけ。
// ブラウザで表示できない形式（Word など）は、別のタブを開いてもダウンロードになり、そのタブはブラウザが閉じる。

(() => {
    if (window.__wmpOpenFilesInNewTab) return;
    window.__wmpOpenFilesInNewTab = true;

    /** ファイルそのもの（pluginfile.php）と、ファイルの活動（mod/resource） */
    function isFileLink(a) {
        if (a.hasAttribute("download") || a.closest("[contenteditable='true'], .editor_atto, .tox")) return false;
        let url;
        try {
            url = new URL(a.href, location.href);
        } catch {
            return false;
        }
        if (url.origin !== location.origin) return false;
        return url.pathname.includes("/pluginfile.php/") || url.pathname.endsWith("/mod/resource/view.php");
    }

    // クリックのたびに target を付ける（あとから描かれたリンクにも効く）。
    // 既定の動作のまま開かせるので、Moodle 側の処理（ポップアップ表示の設定など）が先に動けばそちらが優先される
    document.addEventListener(
        "click",
        (e) => {
            if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
            if (!a || a.target || !isFileLink(a)) return;
            a.target = "_blank";
            if (!/\bnoopener\b/.test(a.rel)) a.rel = `${a.rel} noopener`.trim();
        },
        true
    );
})();
