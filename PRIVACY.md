# プライバシーポリシー（Waseda Moodle Plus）

最終更新: 2026年12月8日

Waseda Moodle Plus（以下「この拡張機能」）は、早稲田大学の Moodle などを使いやすくするための非公式のブラウザ拡張機能です。早稲田大学とは関係ありません。

## 集める情報と、その使い道

この拡張機能は、次の情報を **利用者のブラウザの中だけ** で扱います。開発者のサーバーや第三者に送ることはありません。開発者はこれらの情報を受け取りません。

| 情報 | 使い道 | 保存場所 |
| --- | --- | --- |
| ログイン ID とパスワード（自動ログインを使う場合だけ） | 早稲田大学のログイン画面（Microsoft のサインイン画面・大学の認証サーバー）に送り、自動でログインするため | ブラウザの中。パスワードは AES-GCM で暗号化し、鍵は取り出せない設定でブラウザの中に置く |
| 設定（時間割・色・表示名・メモ・機能のオン／オフなど） | 拡張機能の動作のため | ブラウザの中 |
| Moodle から読み込んだ科目・課題・締切の情報 | 時間割・課題一覧・通知を表示するため。一時的に保存する | ブラウザの中 |

ログイン ID とパスワードは、利用者が自分で入力したときだけ保存されます。設定画面からいつでも消せます。拡張機能を削除すると、ブラウザの中のデータもすべて消えます。

## 通信する相手

この拡張機能が通信するのは、次のサイトだけです。

- 早稲田大学のサイト（`*.waseda.jp`）: Moodle・シラバス・ログインなど、利用者がふだん使うのと同じ通信
- `login.microsoftonline.com`: 早稲田大学のログイン（自動ログインを使う場合）
- `api.github.com`: 新しいバージョンがあるかの確認（GitHub から入れた場合だけ。ストアから入れた場合は通信しない）。バージョン番号を読むだけで、利用者の情報は送らない

広告、アクセス解析、トラッキングは使っていません。情報を売ったり、ほかの目的に使ったりすることはありません。

## 問い合わせ

https://github.com/rindo48/waseda-moodle-plus/issues

---

# Privacy Policy (Waseda Moodle Plus)

Last updated: December 8, 2026

Waseda Moodle Plus is an unofficial browser extension that improves Waseda University's Moodle. It is not affiliated with Waseda University.

- **All data stays in your browser.** The extension does not send any data to the developer or to any third party, and the developer never receives it.
- **Login ID and password** are stored only if you enter them for auto-login. The password is encrypted with AES-GCM using a non-extractable key kept in the browser. They are sent only to Waseda University's sign-in pages (`login.microsoftonline.com` and the university's identity provider) to sign you in. You can delete them in the options page at any time.
- **Settings and cached course/assignment data** are stored locally to provide the features (timetable, assignment list, notifications).
- **Network access** is limited to `*.waseda.jp`, `login.microsoftonline.com`, and, for copies installed from GitHub only, `api.github.com` to check for new versions (no personal data is sent).
- No ads, analytics, or tracking. Data is never sold or used for any other purpose.

Contact: https://github.com/rindo48/waseda-moodle-plus/issues
