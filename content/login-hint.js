// Moodle のログイン画面（/login/index.php）に、自動ログインを設定する入口を出す。
// Microsoft にサインイン済みだと「Waseda University Login」を押しても Microsoft の画面が出ずに入れてしまい、
// その画面に付けるチェックボックス（login-checkbox.js）を見る機会がないため。
// ID・パスワードはこのページには入力させず、拡張機能の設定画面で受け取る（Moodle のページから読めないようにする）。
(() => {
    const WMP = globalThis.WMP;

    WMP.initLoginHint = async (settings) => {
        const providers = document.querySelector(".login-identityproviders");
        if (!providers) return;
        // 自動ログインがオンでも、使えるパスワードが保存されていなければ出す（login-checkbox.js と同じ）
        if (settings.autoLoginEnabled) {
            const summary = await WMP.send("getLoginInfoSummary").catch(() => null);
            if (summary?.hasPassword) return;
        }
        if (document.getElementById("wmp-login-hint")) return;

        const box = WMP.el(
            "div",
            { id: "wmp-login-hint", class: "wmp-scope wmp-login-hint" },
            WMP.el(
                "p",
                { class: "wmp-login-hint-text" },
                WMP.t("Waseda Moodle Plus：ID・パスワードを保存しておくと、次からはこの画面を出さずに自動でログインします。")
            ),
            WMP.el(
                "button",
                {
                    type: "button",
                    class: "wmp-btn",
                    onclick: () => WMP.send("openOptions", { section: "auto-login" }).catch(() => {}),
                },
                WMP.t("自動ログインを設定")
            )
        );
        providers.append(box);
    };
})();
