# ストア掲載用の文章

Chrome ウェブストアと Firefox Add-ons（AMO）の申請画面に、そのまま貼り付けて使う。

- プライバシーポリシーの URL: https://github.com/rindo48/waseda-moodle-plus/blob/main/PRIVACY.md
- ホームページの URL: https://rindo48.github.io/waseda-moodle-plus/ （紹介ページ）
- サポートの URL: https://github.com/rindo48/waseda-moodle-plus/issues
- カテゴリ: 仕事効率化（Chrome: Productivity → Education でも可）／ AMO: Other または Productivity
- 言語: 日本語

## 名前

Waseda Moodle Plus

## 短い説明（Chrome: 132 文字以内／ AMO: Summary 250 文字以内）

早稲田大学の Moodle を使いやすくする非公式の拡張機能。時間割、課題・締切の一覧と通知、自動ログイン、ダークモード、新しいデザインなど。

## 詳しい説明

早稲田大学の Moodle（Waseda Moodle）を使いやすくする、非公式のブラウザ拡張機能です。早稲田大学の公式ツールではありません。

■ 課題一覧
アイコンをクリックすると、締切が近い課題・小テストを一覧で表示します。アイコンに件数を出し、締切の前にはデスクトップ通知でお知らせします。

■ 時間割
ダッシュボードに曜日×時限の時間割を表示します。シラバスから曜日・時限・教室を自動で読み取り、科目ごとの未提出の課題の数も出します。色・表示名・メモは自由に変えられます。

■ 自動ログイン
ログインが切れたとき、保存した ID・パスワードで自動でログインし、元のページに戻ります。パスワードはブラウザの中に暗号化して保存し、外部には送りません。

■ 新しいデザイン
左の縦メニューに今学期の科目を時間割の順に並べ、Ctrl+K で科目・締切・ページをまとめて探せます。旧デザインにいつでも戻せます。

■ そのほか
ダークモード、小テストの残り時間の固定表示、課題提出前のセッション切れの確認、文字数カウンター、ファイルをブラウザで開く、動画のイントロのスキップ、IntelliBoard の閲覧記録を送らない、設定のバックアップ・復元など。

■ プライバシー
情報はすべてブラウザの中だけで扱い、開発者や第三者には送りません。広告・アクセス解析はありません。

紹介ページ: https://rindo48.github.io/waseda-moodle-plus/
ソースコード: https://github.com/rindo48/waseda-moodle-plus

## 英語の説明（任意。審査担当者向けにもあると良い）

An unofficial extension that makes Waseda University's Moodle easier to use: a timetable on the dashboard, a list of upcoming assignments with badge and notifications, automatic sign-in, dark mode, an optional new layout, quiz timer, and more. Not affiliated with Waseda University. All data stays in your browser; nothing is sent to the developer or third parties.

Website: https://rindo48.github.io/waseda-moodle-plus/

---

# Chrome ウェブストア:「プライバシーへの取り組み」タブ

## 単一用途（Single purpose）

Improve the usability of Waseda University's Moodle (wsdmoodle.waseda.jp) and its related university pages (syllabus and sign-in), e.g. timetable, assignment list, automatic sign-in and display improvements.

## 権限が必要な理由（Permission justification）

| 権限 | 理由 |
| --- | --- |
| storage | Stores the user's settings, cached course/assignment data, and (optionally) the encrypted login information locally. |
| alarms | Periodically refreshes the assignment list and badge count (every 30 minutes) and checks for new versions once a day. |
| contextMenus | Adds shortcuts (MyWaseda, grade report, course registration, Waseda mail) to the toolbar icon's right-click menu. |
| scripting | Injects the dark-mode CSS into Moodle pages and registers optional content scripts only for the features the user turns on. All injected code is bundled in the extension. |
| offscreen | The service worker has no DOMParser, so an offscreen document parses HTML from Moodle, the syllabus and the sign-in pages (reason: DOM_PARSER). |
| notifications | Shows desktop notifications before assignment deadlines (can be turned off). |
| declarativeNetRequestWithHostAccess | Optional features implemented with static rule sets, all disabled by default: redirecting the Moodle login page to the auto-login page, blocking Moodle's IntelliBoard tracking requests, opening files in the browser instead of downloading, fixing broken portal/syllabus links, and skipping the intro video. |
| webRequest | Observes redirects of Moodle pages to the login page (onBeforeRedirect, read-only) so that, after automatic sign-in, the user is returned to the page they were opening. |
| Host: *://*.waseda.jp/* | The extension works on Waseda Moodle and related university sites (syllabus, MyWaseda, course registration, grade report, video pages, the university's identity provider). |
| Host: https://login.microsoftonline.com/* | Waseda University signs in through Microsoft Entra ID; needed for the automatic sign-in and the "enable auto-login" checkbox on that page. |

## リモートコード（Remote code）

No, I am not using remote code. （すべてのスクリプトは拡張機能の中に含まれる）

## データの使用（Data usage）

チェックを入れるもの:

- **Authentication information**（パスワード）: 自動ログインのため
- **Personally identifiable information**（ログイン ID = 学籍番号のメールアドレス）: 自動ログインのため
- **Website content**（Moodle の科目・課題の情報）: 時間割・課題一覧の表示のため

3つの宣言すべてにチェックを入れる:

- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

## 審査担当者へのメモ（任意）

The extension only works for Waseda University accounts, so reviewers cannot sign in. All features run on wsdmoodle.waseda.jp and related *.waseda.jp pages. Source code: https://github.com/rindo48/waseda-moodle-plus

---

# Firefox Add-ons（AMO）

- 公開の方法: 「On this site」（listed）。今の GitHub 版と同じ ID（`waseda-moodle-plus@rindo48.github.io`）で出す
- ソースコードの提出: 不要（圧縮・難読化・ビルドをしていないため）
- 審査担当者へのメモ: 上の英語のメモと同じ
- ライセンス: 申請画面で選ぶ必要がある（今はリポジトリにライセンスが無い。MIT などにするなら LICENSE ファイルも足す）
