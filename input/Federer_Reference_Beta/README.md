# 本機參考資料庫

資料夾按正拍、單手反拍、切球、發球、截擊、接發與步伐分類；先確認有權使用再將影片放進來。未能確認的發球種類放在「04_發球/種類待確認」。自己的影片請放在「09_我的實拍」，避免與球員參考片段混淆。

在專案根目錄開啟 PowerShell，可使用 Node.js 執行：

```powershell
node .\reference_library.cjs scan
```

腳本只讀取影片中繼資料，並在本資料夾寫入 `manifest.json`；不錄音、不分析擊球聲、不移動或更改影片。會先檢查常見的影片副檔名和大小，並使用 PATH 中的 `ffprobe` 取得解析度、影格率與時長。若 `ffprobe` 不在 PATH，可提供可執行檔路徑：

```powershell
node .\reference_library.cjs scan --ffprobe "C:\工具\ffprobe.exe"
```

目前這台電腦尚未找到 `ffprobe`；缺少時，清單仍會建立，未知欄位會標示 `null`，狀態為 `ffprobe_unavailable`。掃描已存在的影片但無法讀取資料時，結束代碼為 2；完整成功或資料夾沒有影片時為 0。再次掃描會更新 `manifest.json`，請勿在其中手動填寫資料；手動標註請寫在索引 MD。不要把含私人檔名與資料的 manifest 上傳。

## 取一張畫面（需要 ffmpeg）

在確認影片的使用權限後，可以指定來源與時間，將一張靜態畫面保存在本機抽幀資料夾：

```powershell
node .\reference_library.cjs frame --input ".\input\Federer_Reference_Beta\09_我的實拍\範例.mp4" --time 3.2
```

如 `ffmpeg` 不在 PATH，可加上 `--ffmpeg "C:\工具\ffmpeg.exe"`。抽幀不讀取或輸出音訊；輸出檔名自動生成，已存在時不覆蓋。畫面會以 JPEG 輸出，僅供本機研究。此指令沒有分析球員、骨架或產生教練診斷。

`FPS` 是容器回報的平均或標稱值；慢動作影片可能經過重編碼，不代表原始拍攝 FPS。若需數值比較，仍須人工核對來源、拍攝角度、動作階段和畫面品質。

