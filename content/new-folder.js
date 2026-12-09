// 新デザイン: フォルダ（mod/folder）の中身を、ファイルの一覧として出し直す。
// Moodle はフォルダの中身を YUI の木（小さなアイコン・点線・名前の無い一番上のフォルダ）で出すが、
// 読みにくいので、ファイルごとに「種類・名前・保存」の1行に並べる。サブフォルダは見出しで分ける。
// フォルダのページ（/mod/folder/view.php）と、コースのページに中身を直接出しているフォルダの両方で効く。
// 元の木は隠すだけで消さない（Moodle の JS が後から書き換えても困らないように、リンクは URL から読み直す）。

(() => {
    const WMP = globalThis.WMP;

    /** 拡張子 → 表示する種類と色の組 */
    const KINDS = [
        { kind: "pdf", exts: ["pdf"] },
        { kind: "doc", exts: ["doc", "docx", "odt", "rtf"] },
        { kind: "ppt", exts: ["ppt", "pptx", "odp", "key"] },
        { kind: "xls", exts: ["xls", "xlsx", "ods", "csv"] },
        { kind: "img", exts: ["png", "jpg", "jpeg", "gif", "webp", "svg", "heic", "bmp"] },
        { kind: "media", exts: ["mp4", "mov", "m4v", "webm", "mp3", "m4a", "wav", "aac"] },
        { kind: "zip", exts: ["zip", "7z", "rar", "tar", "gz"] },
        { kind: "code", exts: ["py", "c", "cpp", "h", "java", "js", "ts", "r", "m", "ipynb", "html", "css", "json", "tex"] },
    ];
    const kindOf = (ext) => KINDS.find((k) => k.exts.includes(ext))?.kind ?? "other";

    /** pluginfile の URL → { folder: ["サブ", "フォルダ"], name, ext, open, save } */
    function parseFileUrl(href) {
        let url;
        try {
            url = new URL(href, location.href);
        } catch {
            return null;
        }
        // /pluginfile.php/{context}/mod_folder/content/{revision}/{サブフォルダ…}/{ファイル名}
        const m = url.pathname.match(/\/pluginfile\.php\/\d+\/mod_folder\/content\/\d+\/(.+)$/);
        if (!m) return null;
        const parts = m[1].split("/").map((p) => {
            try {
                return decodeURIComponent(p);
            } catch {
                return p;
            }
        });
        const name = parts.pop();
        const dot = name.lastIndexOf(".");
        const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
        const open = new URL(url);
        open.searchParams.delete("forcedownload");
        const save = new URL(url);
        save.searchParams.set("forcedownload", "1");
        return { folder: parts, name, ext, open: open.href, save: save.href };
    }

    function buildList(files) {
        const { el } = WMP;
        const list = el("div", { class: "wmp-folder" });
        // サブフォルダごとにまとめる（並びは Moodle の順のまま。直下のファイルが先）
        const groups = new Map();
        for (const f of files) {
            const key = f.folder.join(" / ");
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(f);
        }
        const keys = [...groups.keys()].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : 0));
        list.append(el("div", { class: "wmp-folder-count" }, WMP.t("{n} 個のファイル", { n: files.length })));
        for (const key of keys) {
            if (key) list.append(el("div", { class: "wmp-folder-sub" }, key));
            const ul = el("ul", { class: "wmp-folder-files" });
            for (const f of groups.get(key)) {
                ul.append(
                    el(
                        "li",
                        { class: "wmp-folder-file", "data-kind": kindOf(f.ext) },
                        el(
                            "a",
                            { class: "wmp-folder-open", href: f.open, target: "_blank", rel: "noopener", title: WMP.t("別のタブで開く") },
                            el("span", { class: "wmp-folder-kind" }, (f.ext || "file").slice(0, 4).toUpperCase()),
                            el("span", { class: "wmp-folder-name" }, f.name)
                        ),
                        el("a", { class: "wmp-folder-save", href: f.save, download: f.name, title: WMP.t("{name} を保存", { name: f.name }) }, WMP.t("保存"))
                    )
                );
            }
            list.append(ul);
        }
        return list;
    }

    /** フォルダの木（#folder_tree0 など）を1つ、一覧に置き換える */
    function enhance(tree) {
        if (tree.dataset.wmpFolder) return;
        const files = [];
        const seen = new Set();
        for (const a of tree.querySelectorAll('a[href*="/pluginfile.php/"]')) {
            const f = parseFileUrl(a.getAttribute("href"));
            if (!f || seen.has(f.open)) continue;
            seen.add(f.open);
            files.push(f);
        }
        if (!files.length) return;
        tree.dataset.wmpFolder = "1";
        tree.classList.add("wmp-folder-tree-hidden");
        tree.insertAdjacentElement("beforebegin", buildList(files));
    }

    WMP.initNewFolder = function initNewFolder() {
        const run = () => document.querySelectorAll('[id^="folder_tree"]').forEach(enhance);
        run();
        // コースのページでは、回を開いたときなどに中身が後から入ることがある
        let timer = 0;
        new MutationObserver(() => {
            clearTimeout(timer);
            timer = setTimeout(run, 150);
        }).observe(document.body, { childList: true, subtree: true });
    };
})();
