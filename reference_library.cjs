#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, 'input', 'Federer_Reference_Beta');
const MEDIA_EXTENSIONS = new Set(['.mp4','.mov','.m4v','.webm','.avi','.mkv']);
const FOLDERS=['01_正拍','02_單手反拍','03_反手切球','04_發球/平擊','04_發球/側旋',
  '04_發球/上旋_Kick','04_發球/種類待確認','05_正拍截擊','06_反拍截擊',
  '07_接發球','08_步伐與回位','09_我的實拍'];

function options(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (!key.startsWith('--') || i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw new Error('參數格式錯誤：' + key);
    if (Object.hasOwn(out,key)) throw new Error('參數重複：' + key);
    out[key] = argv[++i];
  }
  return out;
}
function commandAvailable(executable) {
  const p = spawnSync(executable, ['-version'], { encoding: 'utf8', timeout: 10000, windowsHide: true });
  return !p.error && p.status === 0;
}
function fraction(value) {
  if (typeof value !== 'string' || !/^\d+\/\d+$/.test(value)) return null;
  const [n,d] = value.split('/').map(Number);
  return d > 0 && n > 0 ? Math.round(n / d * 1000) / 1000 : null;
}
function listFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory() && !['90_本機抽幀','91_本機骨架'].includes(entry.name)) files.push(...listFiles(full));
    else if (entry.isFile() && MEDIA_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) files.push(full);
  }
  return files.sort((a,b)=>a.localeCompare(b,'zh-Hant'));
}
function mediaInfo(executable, filename, run=spawnSync) {
  const p = run(executable, ['-v','error','-select_streams','v:0','-show_entries',
    'stream=width,height,avg_frame_rate,r_frame_rate,duration:format=duration','-of','json',filename],
    { encoding:'utf8', timeout:30000, maxBuffer:1024*1024, windowsHide:true });
  if (p.error || p.status !== 0) return { status:'probe_failed', error:(p.error?.message || p.stderr || 'ffprobe failed').trim().slice(0,300) };
  try {
    const data = JSON.parse(p.stdout), video = data.streams?.[0];
    if (!video) return { status:'no_video_stream' };
    const duration = Number(video.duration ?? data.format?.duration);
    return { status:'ok', width:video.width ?? null, height:video.height ?? null,
      fps_avg:fraction(video.avg_frame_rate), fps_nominal:fraction(video.r_frame_rate),
      duration_seconds:Number.isFinite(duration) && duration > 0 ? duration : null };
  } catch (_) { return { status:'invalid_probe_output' }; }
}
function scan(args, root=ROOT) {
  for (const key of Object.keys(args)) if (key !== '--ffprobe') throw new Error('不支援的參數：'+key);
  fs.mkdirSync(root,{recursive:true});
  for(const folder of FOLDERS)fs.mkdirSync(path.join(root,folder),{recursive:true});
  const executable=args['--ffprobe'] || 'ffprobe', available=commandAvailable(executable), files=listFiles(root);
  const entries=files.map(filename => ({
    path:path.relative(root,filename).split(path.sep).join('/'), bytes:fs.statSync(filename).size,
    category:path.relative(root,filename).split(path.sep)[0],
    width:null, height:null, fps_avg:null, fps_nominal:null, duration_seconds:null,
    ...(available?mediaInfo(executable,filename):{status:'ffprobe_unavailable'})
  }));
  const report={generator:'TimoCoach reference_library',schema_version:1,generated_at:new Date().toISOString(),ffprobe_available:available,
    notes:'僅列出本機資訊；未驗證授權、動作類型或原始拍攝幀率。',videos:entries};
  const target=path.join(root,'manifest.json');
  if(fs.existsSync(target)){
    if(fs.lstatSync(target).isSymbolicLink())throw new Error('manifest.json 是符號連結，為避免覆寫其他檔案而停止。');
    let old;try{old=JSON.parse(fs.readFileSync(target,'utf8'))}catch(_){throw new Error('既有 manifest.json 無法辨識；請備份後再掃描。')}
    if(old.generator!=='TimoCoach reference_library')throw new Error('既有 manifest.json 非此工具建立，為避免覆寫而停止。');
  }
  fs.writeFileSync(target,JSON.stringify(report,null,2)+'\n','utf8');
  console.log('已掃描 '+entries.length+' 個影片：'+target);
  if(!available) console.log('找不到 ffprobe，解析度、FPS 和時長無法讀取；可用 --ffprobe 指定路徑。');
  const errors=entries.filter(e=>e.status!=='ok');
  if(errors.length){console.log('有 '+errors.length+' 個影片資訊無法完整讀取，請檢查 manifest.json。');process.exitCode=2}
}
function frame(args) {
  for (const key of Object.keys(args)) if (!['--input','--time','--ffmpeg'].includes(key)) throw new Error('不支援的參數：'+key);
  if (!args['--input'] || !args['--time']) throw new Error('請提供 --input 和 --time（秒）。');
  const raw=args['--time'];
  if (!/^\d+(?:\.\d+)?$/.test(raw) || !Number.isFinite(Number(raw))) throw new Error('時間必須是非負秒數，例如 3.2。');
  const input=path.resolve(args['--input']);
  if(!fs.existsSync(input)||!fs.statSync(input).isFile()||!MEDIA_EXTENSIONS.has(path.extname(input).toLowerCase())) throw new Error('找不到支援的影片檔。');
  const executable=args['--ffmpeg']||'ffmpeg';
  if(!commandAvailable(executable))throw new Error('找不到 ffmpeg，請安裝或用 --ffmpeg 指定路徑。');
  const folder=path.join(ROOT,'90_本機抽幀');fs.mkdirSync(folder,{recursive:true});
  const base=path.basename(input,path.extname(input)).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,80);
  const output=path.join(folder,base+'_'+raw.replace('.','_')+'s.jpg');
  if(fs.existsSync(output))throw new Error('輸出檔已存在，不會覆蓋：'+output);
  const p=spawnSync(executable,['-nostdin','-v','error','-ss',raw,'-i',input,'-frames:v','1','-an','-n',output],
    {encoding:'utf8',timeout:120000,maxBuffer:1024*1024,windowsHide:true});
  if(p.error||p.status!==0)throw new Error('抽幀失敗：'+(p.error?.message||p.stderr||'請確認時間和影片').trim().slice(0,400));
  if(!fs.existsSync(output)||fs.statSync(output).size===0)throw new Error('未輸出畫面；時間可能超出影片範圍。');
  console.log('已儲存本機畫面：'+output);
}
if (require.main === module) {
  try {
    const [command='scan',...args]=process.argv.slice(2);
    if(command==='scan')scan(options(args));
    else if(command==='frame')frame(options(args));
    else throw new Error('用法：node reference_library.cjs scan [--ffprobe 路徑]，或 frame --input 影片 --time 秒數 [--ffmpeg 路徑]');
  } catch(error) { console.error('錯誤：'+error.message);process.exitCode=1; }
}
module.exports={fraction,options,mediaInfo,scan};
