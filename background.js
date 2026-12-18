// バックグラウンド（Service Worker）。各画面からのメッセージを受けて、Moodle との通信などを行う。
// lib/defaults.js は globalThis.WMP を作るので、bg/* より先に読み込む必要がある。
import "./lib/defaults.js";
// 言語（WMP.t）。bg/* が WMP.getSettings を取り出す前に、言語を決める処理を足しておく
import "./lib/i18n.js";
import "./lib/i18n-en.js";
import "./lib/syllabus-info.js";
import { clearCaches, getCalendarMonth, getCourses, getSessionKey, getTimeline, refreshTimelineAfterActivity, setSessionKeyCache, touchSession } from "./bg/moodle.js";
import { loginToMoodle, fetchSessionKeyFromPage, getLoginInfo } from "./bg/login.js";
import { getLoginInfoSummary, migratePlainPassword, saveLoginInfo } from "./bg/credentials.js";
import { collectSyllabusInformation, getCollectProgress } from "./bg/syllabus.js";
import { applyDarkModeToOpenTabs, syncFeatures } from "./bg/features.js";
import { BADGE_ALARM, handleNotificationClick, updateBadge } from "./bg/badge.js";
import { createLauncherMenus, handleLauncherClick, prepareLaunch } from "./bg/launcher.js";
import { UPDATE_ALARM, checkForUpdate } from "./bg/update-check.js";

const { onSettingsChanged, LOGIN_INFO_KEY, MOODLE_ORIGIN } = globalThis.WMP;

/** openLauncher で開いてよいページ（pages/launcher.js が扱えるもの） */
const LAUNCH_TARGETS = ["my_waseda", "grade_inquiry", "course_registration", "portal", "waseda_email"];

const handlers = {
    getTimeline: (p) => getTimeline(p ?? {}),
    getCourses: (p) => getCourses(p ?? {}),
    getCalendarMonth: (p) => getCalendarMonth(p),
    /** Moodle のページ（コンテンツスクリプト）からは設定画面を直接開けないので、代わりに開く */
    openOptions: (p) =>
        p?.section
            ? chrome.tabs.create({ url: chrome.runtime.getURL(`options/options.html#${encodeURIComponent(p.section)}`) })
            : chrome.runtime.openOptionsPage(),
    /** MyWaseda などを、ログインを済ませるページ経由で開く */
    openLauncher: ({ target }) => {
        if (!LAUNCH_TARGETS.includes(target)) throw new Error(globalThis.WMP.t("開けないページです"));
        return chrome.tabs.create({ url: chrome.runtime.getURL(`pages/launcher.html?target=${target}`) });
    },
    setSessionKey: async ({ sessionKey }) => {
        await setSessionKeyCache(sessionKey);
    },
    touchSession: ({ sessionKey }) => touchSession(sessionKey),
    getSessionKey: () => getSessionKey(),
    /**
     * 自動ログインページ用: 通常はブラウザ側で最後のリダイレクトを行うので、ここでは SAML の手前まで進める。
     * complete のときは最後まで済ませる（戻り先のページを直接開くため）
     */
    autoLogin: (p) => loginToMoodle({ skipCheck: true, skipFinalRedirect: !p?.complete }),
    /** 自動ログインページ用: このタブがログイン画面に飛ばされる直前に開こうとしていた URL（無ければ null） */
    takeReturnUrl: async (_payload, sender) => {
        const key = `${RETURN_URL_KEY}:${sender.tab?.id}`;
        const { [key]: saved } = await chrome.storage.session.get(key);
        await chrome.storage.session.remove(key);
        return saved && Date.now() - saved.at < RETURN_URL_TTL_MS ? saved.url : null;
    },
    /**
     * 設定画面の「ログインを試す」用
     * @returns {Promise<"ok" | "failed" | "alreadyLoggedIn">}
     */
    testLogin: async () => {
        await getLoginInfo();
        // ログイン済みだと ID・パスワードを使わずに通ってしまうので、試せないことを伝える
        if (await fetchSessionKeyFromPage()) return "alreadyLoggedIn";
        const key = await loginToMoodle({ skipCheck: true });
        if (key) await setSessionKeyCache(key);
        return key ? "ok" : "failed";
    },
    getLoginStatus: async () => {
        const { hasPassword } = await getLoginInfoSummary();
        const key = await fetchSessionKeyFromPage().catch(() => null);
        if (key) await setSessionKeyCache(key);
        return { hasLoginInfo: hasPassword, loggedIn: Boolean(key) };
    },
    /** 設定画面・Microsoft のサインイン画面用: ログイン情報を暗号化して保存し、自動ログインを有効にする */
    saveLoginInfo: async ({ userId, password }) => {
        await saveLoginInfo({ userId, password });
        await globalThis.WMP.setSettings({ autoLoginEnabled: true });
    },
    /** 設定画面用: 保存した ID と、パスワードが保存済みかどうか（パスワードそのものは返さない） */
    getLoginInfoSummary: () => getLoginInfoSummary(),
    collectSyllabus: (p) => {
        // 時間がかかるので待たずに返し、進捗は getCollectProgress で確認してもらう
        collectSyllabusInformation(p ?? {}).catch((e) => console.error(e));
        return getCollectProgress();
    },
    getCollectProgress: () => getCollectProgress(),
    clearCaches: () => clearCaches(),
    /** 小テスト・課題などのページを開いたとき: 締切を取り直す（待たずに返す） */
    activityVisited: () => {
        refreshTimelineAfterActivity().catch(() => {});
    },
    updateBadge: (p) => updateBadge(p ?? {}),
    syncFeatures: () => syncFeatures(),
    prepareLaunch: ({ target }) => prepareLaunch(target),
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.target === "offscreen") return false; // オフスクリーン宛てのメッセージは無視
    const handler = handlers[message?.type];
    if (!handler) return false;
    Promise.resolve()
        .then(() => handler(message.payload, sender))
        .then((result) => sendResponse({ ok: true, result }))
        .catch((e) => sendResponse({ ok: false, error: String(e?.message ?? e), name: e?.name }));
    return true;
});

// ログインが切れたページを開くと Moodle はログイン画面へリダイレクトする（そこを自動ログインページに差し替えている）。
// ログイン後にそのページへ戻れるよう、リダイレクト元の URL をタブごとに覚えておく
const RETURN_URL_KEY = "wmpReturnUrl";
const RETURN_URL_TTL_MS = 5 * 60 * 1000;
chrome.webRequest.onBeforeRedirect.addListener(
    (details) => {
        if (details.tabId < 0 || !details.redirectUrl.startsWith(`${MOODLE_ORIGIN}/login/index.php`)) return;
        if (/^\/(login|auth)\//.test(new URL(details.url).pathname)) return;
        chrome.storage.session.set({ [`${RETURN_URL_KEY}:${details.tabId}`]: { url: details.url, at: Date.now() } });
    },
    { urls: [`${MOODLE_ORIGIN}/*`], types: ["main_frame"] }
);

// アラームはブラウザの再起動で消えることがあるので、Service Worker が起動するたびに確認する
chrome.alarms.get(BADGE_ALARM).then((alarm) => {
    if (!alarm) chrome.alarms.create(BADGE_ALARM, { periodInMinutes: 30 });
});
// 新しいバージョンの確認は1日1回（最初は起動の1分後）
chrome.alarms.get(UPDATE_ALARM).then((alarm) => {
    if (!alarm) chrome.alarms.create(UPDATE_ALARM, { delayInMinutes: 1, periodInMinutes: 24 * 60 });
});

// 以前の版で暗号化せずに保存したパスワードを、暗号化した形に置き換える
migratePlainPassword().catch((e) => console.error("migratePlainPassword failed", e));

chrome.runtime.onInstalled.addListener(async (details) => {
    await createLauncherMenus();
    await syncFeatures();
    updateBadge();
    if (details.reason === "install") {
        chrome.tabs.create({ url: chrome.runtime.getURL("options/options.html?welcome=1") });
    }
});

chrome.runtime.onStartup.addListener(() => {
    syncFeatures();
    updateBadge();
});

chrome.contextMenus.onClicked.addListener(handleLauncherClick);
chrome.notifications.onClicked.addListener(handleNotificationClick);

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === BADGE_ALARM) updateBadge({ force: true });
    if (alarm.name === UPDATE_ALARM) globalThis.WMP.getSettings().then(checkForUpdate);
});

const BADGE_KEYS = [
    "timelineEnabled", "badgeEnabled", "badgeDeadlineRangeDays", "timelineHiddenEventIds",
    "timelineHiddenCourses", "timelineHiddenModuleNames", "timelineForwardDays", "timelineHideExpectCompletion",
];

onSettingsChanged((_settings, changedKeys) => {
    syncFeatures();
    if (changedKeys.includes("darkMode") || changedKeys.includes("darkModeMethod")) applyDarkModeToOpenTabs();
    if (changedKeys.some((k) => BADGE_KEYS.includes(k))) updateBadge();
    if (changedKeys.includes("updateCheckEnabled")) checkForUpdate(_settings);
    if (changedKeys.includes("language")) relabel();
    // 「よく開く科目を先に読み込む」を切ったら、数えていた科目を開いた回数も消す（content/preload-likely.js）
    if (changedKeys.includes("preloadLikelyCourses") && !_settings.preloadLikelyCourses) chrome.storage.local.remove("courseVisits");
});

/** 言語が変わったら、右クリックメニューとアイコンの説明を作り直す */
function relabel() {
    createLauncherMenus();
    updateBadge();
}

chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[LOGIN_INFO_KEY]) syncFeatures();
    // Moodle の言語設定を変えたとき（content が lib/i18n.js で覚える）
    if (area === "local" && changes.moodleLang) relabel();
    // 締切を裏で取り直したとき（古いキャッシュを先に返している）にも、バッジの数を合わせる
    if (area === "local" && changes.timelineCache?.newValue) updateBadge();
});
