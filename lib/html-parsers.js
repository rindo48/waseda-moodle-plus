// HTML を DOMParser で解析して、必要な情報だけを返す。
// Chrome ではオフスクリーンドキュメント（offscreen/offscreen.js）から、Firefox ではバックグラウンドから直接使う。

const parsers = {
    /** ログイン処理用: 最初の script の $Config と、各フォームの action / hidden input */
    forms(doc) {
        const firstScript = doc.getElementsByTagName("script")[0]?.textContent ?? "";
        let msConfig = null;
        const match = firstScript.match(/\$Config=(\{[\s\S]*\});?\s*(\/\/\]\]>)?\s*$/);
        if (match) {
            try {
                msConfig = JSON.parse(match[1]);
            } catch {
                msConfig = null;
            }
        }
        const forms = Array.from(doc.getElementsByTagName("form")).map((form) => ({
            name: form.getAttribute("name"),
            action: form.getAttribute("action"),
            hidden: Object.fromEntries(
                Array.from(form.querySelectorAll('input[type="hidden"]')).map((e) => [
                    e.getAttribute("name"),
                    e.getAttribute("value") ?? "",
                ])
            ),
        }));
        // フォームの外にある hidden input も拾う（SAML の自動送信ページ用）
        const allHidden = Object.fromEntries(
            Array.from(doc.querySelectorAll('input[type="hidden"]')).map((e) => [
                e.getAttribute("name"),
                e.getAttribute("value") ?? "",
            ])
        );
        return { msConfig, forms, allHidden };
    },

    /**
     * 科目の課題一覧（/mod/assign/index.php。Moodle 5 では「活動の概要」ページに転送される）。
     * 課題ごとの cmid・名前・提出ステータスの文。提出ステータスの列が無ければ（先生として見ている など）空にする
     */
    assignOverview(doc) {
        const rows = [];
        for (const table of doc.querySelectorAll("table.course-overview-table")) {
            if (!table.querySelector('th[data-mdl-overview-column="submissionstatus"]')) continue;
            for (const tr of table.querySelectorAll("tbody tr[data-mdl-overview-cmid]")) {
                const link = tr.querySelector('a[href*="/mod/assign/view.php"]');
                if (!link) continue;
                const status = tr.querySelector('[data-mdl-overview-item="submissionstatus"]');
                rows.push({
                    cmid: tr.getAttribute("data-mdl-overview-cmid"),
                    name: link.textContent.trim(),
                    url: link.getAttribute("href"),
                    status: (status?.getAttribute("data-mdl-overview-value") ?? status?.textContent ?? "").trim(),
                });
            }
        }
        return rows;
    },

    /** 課題のページ: Moodle で設定された日付（「期限: …」など）の文と、説明文 */
    assignView(doc) {
        const dates = doc.querySelector('[data-region="activity-dates"], .activity-dates');
        const description = doc.querySelector(".activity-description, #intro");
        // <br> や段落の区切りで文がつながらないよう、区切りに空白を入れてから文を取る
        description?.querySelectorAll("br, p, div, li").forEach((e) => e.after(" "));
        return {
            dates: (dates?.textContent ?? "").replace(/\s+/g, " ").trim(),
            description: (description?.textContent ?? "").replace(/\s+/g, " ").trim(),
        };
    },

    /** シラバス検索結果の表 */
    syllabusSearch(doc) {
        const message = doc.getElementsByClassName("ch-message")[0]?.textContent?.trim();
        if (message === "検索結果は0件です。" || message === "0 Search Result") return [];

        const table = doc.getElementsByClassName("ct-vh")[0];
        if (!table) throw new Error("シラバス検索結果の表が見つかりません");

        const results = [];
        const rows = table.getElementsByTagName("tr");
        for (let i = 1; i < rows.length; i++) {
            const cells = rows[i].getElementsByTagName("td");
            const key = cells[2]
                ?.getElementsByTagName("a")[0]
                ?.getAttribute("data-wmp-onclick")
                ?.match(/post_submit\('JAA104DtlSubCon', '(.*)'\)/)?.[1];
            if (!key) continue;
            results.push({
                year: parseInt(cells[0].textContent.trim()) || undefined,
                courseCode: cells[1].textContent.trim(),
                courseTitle: cells[2].textContent.trim(),
                instructors: cells[3].textContent.trim().split("／"),
                term: cells[5].textContent.trim(),
                dayPeriod: cells[6].textContent.trim(),
                classroom: cells[7].textContent.trim(),
                key,
            });
        }
        return results;
    },

    /** シラバス詳細ページの「授業情報」表を { 見出し: 値 } にする */
    syllabusDetail(doc) {
        const table = doc.getElementsByClassName("ct-common")[0];
        if (!table) throw new Error("シラバスの授業情報が見つかりません");
        const info = {};
        for (const th of Array.from(table.getElementsByTagName("th"))) {
            const td = th.nextElementSibling;
            if (!td || td.nodeName.toUpperCase() !== "TD") continue;
            info[th.textContent.trim()] = td.textContent.trim();
        }
        return info;
    },

    /** 過年度シラバス検索の年度一覧 */
    oldSyllabusYears(doc) {
        const options = Array.from(doc.getElementById("nendo")?.getElementsByTagName("option") ?? []);
        return options
            .slice(1)
            .map((o) => parseInt(o.getAttribute("value") ?? "", 10))
            .filter((n) => !Number.isNaN(n));
    },
};

/**
 * @param {"forms" | "assignOverview" | "assignView" | "syllabusSearch" | "syllabusDetail" | "oldSyllabusYears"} op - 解析の種類
 * @param {string} html - HTML
 */
export function parseHTMLWithDOM(op, html) {
    const parser = parsers[op];
    if (!parser) throw new Error(`unknown op: ${op}`);
    // onclick などのインラインイベントハンドラは、解析するだけで拡張機能の CSP 違反として
    // エラーに記録されるので、data-wmp-on* に名前を変えてから解析する
    const safe = html.replace(/<[a-z](?:[^>"']|"[^"]*"|'[^']*')*>/gi, (tag) =>
        tag.replace(/("[^"]*"|'[^']*')|(\s)on([a-z]+\s*=)/gi, (m, quoted, space, rest) =>
            quoted ? quoted : `${space}data-wmp-on${rest}`
        )
    );
    return parser(new DOMParser().parseFromString(safe, "text/html"));
}
