<!--
Qiita・Zenn・note 向けの紹介記事の下書き。そのまま貼って、自分の言葉に直してから公開する。
- タイトル候補は下の3つ。検索で引っかかってほしい言葉（早稲田・Moodle・拡張機能・時間割）を入れてある
- Qiita のタグ候補: Chrome拡張, ChromeExtension, Firefox, JavaScript, 早稲田大学
- Zenn のトピック候補: chromeextension, javascript, firefox, moodle
- 画像は store/images/ のスクリーンショット（架空の科目で撮ったもの）を使う
- 「作った理由」の段落は、自分が実際に困ったことに書き換えると読まれやすい
-->

# 早稲田の Moodle を使いやすくする Chrome 拡張機能「Waseda Moodle Plus」を作った

<!-- タイトル候補
1. 早稲田の Moodle を使いやすくする Chrome 拡張機能「Waseda Moodle Plus」を作った
2. Waseda Moodle に時間割と締切一覧を足すブラウザ拡張機能を作った（Chrome・Edge・Firefox）
3. 早稲田生向け：Moodle のログイン切れと締切の見落としをなくす拡張機能
-->

早稲田大学の Moodle（Waseda Moodle）を毎日使っていて不便だったところを直す、ブラウザの拡張機能を作りました。Chrome ウェブストアで無料で公開しています。

- Chrome ウェブストア: https://chromewebstore.google.com/detail/nbnefmjoeahdagcgcegcafenjfehnhla
- 紹介ページ: https://rindo48.github.io/waseda-moodle-plus/
- ソースコード（GitHub）: https://github.com/rindo48/waseda-moodle-plus

大学の公式ツールではなく、個人で作っている非公式のものです。

![ダッシュボードに時間割と課題一覧を出したところ](screenshot-1-dashboard.jpg)

## 作った理由

<!-- ここは自分の体験に書き換える。例： -->
Moodle を使っていて、次のことに毎日ちょっとずつ困っていました。

- ログインがすぐ切れて、開きたかったページにたどり着くまでに何回もクリックする
- どの科目にいつ締切があるのか、科目のページを一つずつ開かないとわからない
- 自分の時間割がどこにも表示されない
- 夜に見るとまぶしい

[Better Waseda Moodle](https://github.com/mkihr-ojisan/better-waseda-moodle)（MIT License）という先輩の拡張機能があり、それを参考にしながら、今の Moodle に合わせて作り直しました。

## できること

### 時間割

ダッシュボードに曜日×時限の時間割を出します。シラバスから曜日・時限・教室を自動で読み取るので、自分で入力する必要はありません。科目ごとに未提出の課題の数も表示します。色・表示名・メモは自由に変えられます。

### 課題・締切の一覧と通知

ツールバーのアイコンを押すと、締切が近い課題と小テストを一覧で出します。アイコンには件数が出て、締切の前にはデスクトップ通知が届きます。

![締切が近い課題の一覧](screenshot-2-popup.jpg)

### 自動ログイン

ログインが切れていたら、保存した ID とパスワードで自動でログインし、開こうとしていたページに戻ります。パスワードはブラウザの中で暗号化（AES-GCM）して保存し、外部には送りません。

### ダークモード

Moodle のすべてのページを暗い配色にします。パソコンの設定に合わせて自動で切り替えることもできます。

![ダークモード](screenshot-3-dark.jpg)

### 新しいデザイン

左の縦メニューに今学期の科目を並べ、Ctrl+K で科目・締切・ページをまとめて探せる新しいデザインも用意しました。設定でいつでも元のデザインに戻せます。

### そのほか

- 小テストの残り時間を画面に固定して表示
- 課題を提出する前にログイン切れを確かめる
- フォルダの資料をファイルの一覧で表示し、PDF を別のタブで開く
- 動画のイントロを飛ばす、IntelliBoard の閲覧記録を送らない
- 設定のバックアップと復元

機能は設定画面で一つずつオン・オフできます。

## データの扱い

時間割・設定・ログイン情報は、使っているパソコンのブラウザの中にだけ保存します。開発者のサーバーはなく、広告やアクセス解析も入っていません。通信するのは早稲田大学のサイトと、大学のログインに使う Microsoft のログイン画面だけです。

ソースコードはすべて GitHub で公開しているので、気になる人は中身を確かめられます。

- プライバシーポリシー: https://github.com/rindo48/waseda-moodle-plus/blob/main/PRIVACY.md

## 入れ方

- **Chrome・Edge・Brave**: [Chrome ウェブストア](https://chromewebstore.google.com/detail/nbnefmjoeahdagcgcegcafenjfehnhla)で「Chrome に追加」を押す
- **Firefox**: ストアは審査中です。それまでは [GitHub の Releases](https://github.com/rindo48/waseda-moodle-plus/releases) から署名済みの .xpi を入れられます

Chrome の「保護強化機能」をオンにしていると、入れるときに「信頼できません」という注意が出ることがあります。公開して間もない拡張機能すべてに出るもので、「続行してインストール」で入ります。

## 技術的な話（任意）

<!-- Qiita・Zenn ならここを厚くすると技術者に読まれる。note なら削ってよい -->

- Manifest V3。ビルドなしの素の JavaScript で、フォルダをそのまま読み込めば動く
- 課題一覧は Moodle の Web サービス（`core_calendar_get_action_events_by_timesort`）から取得
- サービスワーカーでは DOMParser が使えないので、シラバスやログイン画面の HTML は offscreen document で解析
- 自動ログインのパスワードは Web Crypto API の AES-GCM で暗号化し、鍵は取り出せない設定（non-extractable）で IndexedDB に保存
- 機能ごとに `chrome.scripting.registerContentScripts` と declarativeNetRequest のルールセットを切り替えて、オフの機能は読み込まない
- Firefox 版は同じコードを `web-ext sign` で署名

## さいごに

不具合や「こういう機能がほしい」という要望は、GitHub の Issues で受け付けています。使ってみて便利だったら、Chrome ウェブストアでレビューをもらえるとうれしいです。
