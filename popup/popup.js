// ツールバーアイコンのポップアップ: 締切が近い課題などの一覧。

(async () => {
    const WMP = globalThis.WMP;
    const { el } = WMP;

    const body = document.getElementById("body");
    const updated = document.getElementById("updated");
    const search = document.getElementById("search");
    const refreshButton = document.getElementById("refresh");

    let settings = await WMP.getSettings();
    WMP.applyUiTheme(settings);
    WMP.translateDom();

    let events = null;
    let undated = [];
    let kind = "";
    let lastError = null;

    document.getElementById("open-settings").addEventListener("click", () => chrome.runtime.openOptionsPage());

    // 新しいバージョンがあるとき（bg/update-check.js が保存した結果）だけ、ヘッダーの下に案内を出す
    chrome.storage.local.get("updateInfo").then(({ updateInfo }) => {
        if (!updateInfo?.version) return;
        const notice = document.getElementById("update-notice");
        notice.href = updateInfo.url;
        notice.textContent = WMP.t("新しいバージョン {latest} が出ています（今は {current}）。ダウンロード →", { latest: updateInfo.version, current: chrome.runtime.getManifest().version });
        notice.hidden = false;
    });
    document.querySelectorAll("[data-launch]").forEach((a) =>
        a.addEventListener("click", (e) => {
            e.preventDefault();
            chrome.tabs.create({ url: chrome.runtime.getURL(`pages/launcher.html?target=${a.dataset.launch}`) });
        })
    );
    // ポップアップ内のリンクは新しいタブで開く（ポップアップ内で遷移しないように）
    document.addEventListener("click", (e) => {
        const a = e.target.closest("a[href^='http']");
        if (!a) return;
        e.preventDefault();
        chrome.tabs.create({ url: a.href });
        window.close();
    });

    document.querySelectorAll("#kind-filter button").forEach((button) =>
        button.addEventListener("click", () => {
            kind = button.dataset.kind;
            document.querySelectorAll("#kind-filter button").forEach((b) => b.classList.toggle("is-active", b === button));
            render();
        })
    );
    search.addEventListener("input", render);
    refreshButton.addEventListener("click", () => load(true));

    WMP.onSettingsChanged((next) => {
        settings = next;
        load(false);
    });

    function filtered(list = events) {
        if (!kind) return list;
        if (kind === "other") return list.filter((e) => e.modulename !== "assign" && e.modulename !== "quiz");
        return list.filter((e) => e.modulename === kind);
    }

    function render() {
        if (!events) return;
        const children = [];
        if (lastError) {
            children.push(el("div", { class: "wmp-error pp-stale" }, WMP.t("最新の情報を取得できませんでした（{error}）。前回取得した内容を表示しています。", { error: lastError })));
        }
        children.push(
            WMP.renderTimeline(filtered(), settings, {
                filter: search.value,
                onHide: (e) => WMP.hideEvent(e),
                undated: filtered(undated),
            })
        );
        body.replaceChildren(...children);
    }

    function renderLoginRequired(hasLoginInfo) {
        body.replaceChildren(
            el(
                "div",
                { class: "pp-login" },
                el("strong", {}, WMP.t("Waseda Moodle にログインしていません")),
                el(
                    "p",
                    {},
                    hasLoginInfo
                        ? WMP.t("自動ログインに失敗しました。Moodle を開いて手動でログインしてください。")
                        : WMP.t("Moodle にログインすると課題の一覧が表示されます。自動ログインを設定すると、ログインの手間が省けます。")
                ),
                el(
                    "div",
                    { class: "row" },
                    el("a", { class: "wmp-btn is-primary", href: "https://wsdmoodle.waseda.jp/my/" }, WMP.t("Moodle を開く")),
                    hasLoginInfo
                        ? null
                        : el("button", { class: "wmp-btn", onclick: () => chrome.runtime.openOptionsPage() }, WMP.t("自動ログインを設定"))
                )
            )
        );
    }

    async function load(force) {
        refreshButton.disabled = true;
        if (force || !events) body.replaceChildren(el("div", { class: "pp-loading" }, el("div", { class: "wmp-spinner" })));
        try {
            const result = await WMP.send("getTimeline", { force });
            events = result.value;
            undated = result.undated ?? [];
            lastError = result.error ?? null;
            updated.textContent = WMP.t("{time} 時点", { time: WMP.timeFormat.format(new Date(result.timestamp)) });
            render();
            WMP.send("updateBadge").catch(() => {});
        } catch (e) {
            if (/ログインしていません|ログイン情報|not logged in|login details/i.test(e.message)) {
                const status = await WMP.send("getLoginStatus").catch(() => ({}));
                renderLoginRequired(status.hasLoginInfo);
            } else {
                body.replaceChildren(el("div", { class: "wmp-error" }, WMP.t("読み込みに失敗しました: {message}", { message: e.message })));
            }
        } finally {
            refreshButton.disabled = false;
        }
    }

    if (!settings.timelineEnabled) {
        body.replaceChildren(
            el(
                "div",
                { class: "pp-login" },
                el("p", {}, WMP.t("課題一覧は設定でオフになっています。")),
                el("button", { class: "wmp-btn", onclick: () => chrome.runtime.openOptionsPage() }, WMP.t("設定を開く"))
            )
        );
        return;
    }

    search.focus();
    load(false);
    WMP.onCacheUpdated((changed) => changed.includes("timeline") && load(false));
})();
