// Client-side experimental comparison of two user-selected videos. No audio is analysed.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TwoClipEngine=factory()})(typeof window!=='undefined'?window:globalThis,function(){
  const ids=[0,12,11,14,13,16,15,24,23,26,25,28,27];
  const specs={right_elbow:{name:'右手肘',points:[1,3,5],cue:'先留意揮拍時右手臂伸展與彎曲的變化。'},right_knee:{name:'右膝',points:[7,9,11],cue:'先留意準備和揮拍過程中右腿的支撐與彎曲。'},left_knee:{name:'左膝',points:[8,10,12],cue:'先留意準備和揮拍過程中左腿的支撐與彎曲。'}};
  function convert(p,t,w,h){
    if(!Array.isArray(p)||!w||!h)return {t,points:[]};
    return {t,points:ids.map(i=>{const q=p[i];if(!q||!Number.isFinite(q.x)||!Number.isFinite(q.y))return null;return {x:q.x*w,y:q.y*h,v:q.x>=0&&q.x<=1&&q.y>=0&&q.y<=1&&Number.isFinite(q.visibility)?q.visibility:0}})};
  }
  function visible(p){return !!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.v)&&p.v>=.65}
  function angle(p,idx){
    const [a,b,c]=idx.map(i=>p[i]);if(![a,b,c].every(visible))return null;
    const ux=a.x-b.x,uy=a.y-b.y,vx=c.x-b.x,vy=c.y-b.y,lu=Math.hypot(ux,uy),lv=Math.hypot(vx,vy);
    if(lu<1||lv<1)return null;
    return Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/(lu*lv))))*180/Math.PI;
  }
  function torso(p){
    if(![p[1],p[2],p[7],p[8]].every(visible))return null;
    return Math.hypot((p[1].x+p[2].x-p[7].x-p[8].x)/2,(p[1].y+p[2].y-p[7].y-p[8].y)/2);
  }
  function windowFor(frames){
    if(!Array.isArray(frames)||frames.length<8)return {error:'可用畫面少於 8 格，無法判讀。'};
    let peak=-1,peakTime=null;
    for(let i=1;i<frames.length;i++){
      const f=frames[i],prev=frames[i-1],dt=f.t-prev.t,torsoSize=torso(f.points);
      if(!Number.isFinite(dt)||dt<=0||dt>.3||!torsoSize||torsoSize<1||!visible(f.points[5])||!visible(prev.points[5]))continue;
      const v=Math.hypot(f.points[5].x-prev.points[5].x,f.points[5].y-prev.points[5].y)/torsoSize/dt;
      if(v>peak){peak=v;peakTime=f.t}
    }
    if(peakTime===null||peak<.45)return {error:'沒有找到足夠清楚的手臂動作；請使用全身清楚入鏡的片段。'};
    const selected=frames.filter(f=>f.t>=peakTime-.6&&f.t<=peakTime+.9);
    if(selected.length<8||selected[selected.length-1].t-selected[0].t<.7)return {error:'揮拍前後畫面不足，請換成包含完整準備與收拍的影片。'};
    if(selected.some((f,i)=>i&&f.t-selected[i-1].t>.3))return {error:'畫面資料有中斷，無法判讀。'};
    return {frames:selected,peakTime};
  }
  function sampleAt(seq,phase){
    const time=seq[0].t+phase*(seq[seq.length-1].t-seq[0].t);
    let i=0;while(i<seq.length-2&&seq[i+1].t<time)i++;
    const a=seq[i],b=seq[i+1],delta=b.t-a.t;if(delta<=0)return null;
    return a.value+(b.value-a.value)*(time-a.t)/delta;
  }
  function compare(a,b){
    const mine=windowFor(a),ref=windowFor(b);if(mine.error)return {status:'unavailable',reason:'你的影片：'+mine.error};if(ref.error)return {status:'unavailable',reason:'參考影片：'+ref.error};
    const output=[];
    for(const [id,spec] of Object.entries(specs)){
      const mineSeries=mine.frames.map(f=>({t:f.t,value:angle(f.points,spec.points)}));
      const refSeries=ref.frames.map(f=>({t:f.t,value:angle(f.points,spec.points)}));
      if(mineSeries.some(x=>x.value===null)||refSeries.some(x=>x.value===null))continue;
      let sum=0;for(let i=0;i<=10;i++)sum+=Math.abs(sampleAt(mineSeries,i/10)-sampleAt(refSeries,i/10));
      output.push({id,name:spec.name,difference:Math.round(sum/11),cue:spec.cue});
    }
    if(output.length<2||!output.some(x=>x.id==='right_elbow'))return {status:'unavailable',reason:'右手臂或其他關鍵關節被遮住或未完整入鏡，可比較的項目不足。'};
    output.sort((x,y)=>y.difference-x.difference);
    return {status:'observed',items:output.slice(0,2),mineWindow:[mine.frames[0].t,mine.frames[mine.frames.length-1].t],referenceWindow:[ref.frames[0].t,ref.frames[ref.frames.length-1].t]};
  }
  return {convert,windowFor,compare};
});

if(typeof window!=='undefined')(() => {
  const $=id=>document.getElementById(id),mine=$('autoMineVideo'),ref=$('autoRefVideo');
  const mineFile=$('autoMineFile'),refFile=$('autoRefFile'),button=$('autoAnalyze'),status=$('autoStatus'),output=$('autoResults');
  let mineUrl=null,refUrl=null;
  function attach(input,video,which){input.addEventListener('change',()=>{const file=input.files?.[0];if(!file)return;const old=which==='mine'?mineUrl:refUrl;if(old)URL.revokeObjectURL(old);const u=URL.createObjectURL(file);if(which==='mine')mineUrl=u;else refUrl=u;video.src=u;video.load();status.textContent='影片已選擇；準備好兩段後按「開始分析」。';output.replaceChildren()})}
  attach(mineFile,mine,'mine');attach(refFile,ref,'ref');
  function waitFor(video,event,timeout=12000){return new Promise((resolve,reject)=>{let timer;const done=()=>{clearTimeout(timer);video.removeEventListener(event,done);video.removeEventListener('error',bad);resolve()};const bad=()=>{clearTimeout(timer);video.removeEventListener(event,done);video.removeEventListener('error',bad);reject(Error('影片無法讀取，請換成 iPhone 可播放的 MP4 或 MOV。'))};video.addEventListener(event,done,{once:true});video.addEventListener('error',bad,{once:true});timer=setTimeout(()=>{video.removeEventListener(event,done);video.removeEventListener('error',bad);reject(Error('影片讀取逾時，請換一段短片再試。'))},timeout)})}
  async function prepare(video){if(video.error)throw Error('影片無法讀取，請換成 iPhone 可播放的 MP4 或 MOV。');if(video.readyState<1)await waitFor(video,'loadedmetadata');if(!Number.isFinite(video.duration)||video.duration<1.2)throw Error('請選擇至少 1.2 秒、包含完整揮拍的影片。');if(video.duration>20)throw Error('測試版目前每段影片最多 20 秒，請先選擇較短的片段。');if(!video.videoWidth||!video.videoHeight)throw Error('無法讀取影片尺寸。')}
  async function seek(video,time){const target=Math.min(Math.max(0,time),Math.max(0,video.duration-.04));if(video.readyState<2)await waitFor(video,'loadeddata');if(Math.abs(video.currentTime-target)<.001)return;const wait=waitFor(video,'seeked');video.currentTime=target;await wait;if(video.readyState<2)await waitFor(video,'loadeddata')}
  async function sample(video,pose,holder,title){const frames=[],end=Math.max(0,video.duration-.05);for(let i=0;i<=Math.floor(end*10);i++){const time=i/10;status.textContent=title+'：讀取 '+Math.round(time/video.duration*100)+'%';await seek(video,time);holder.current=null;await pose.send({image:video});frames.push(window.TwoClipEngine.convert(holder.current,time,video.videoWidth,video.videoHeight))}return frames}
  function show(result){output.replaceChildren();if(result.status!=='observed'){status.textContent='無法判讀：'+result.reason;return}status.textContent='已完成初步比較。下面是畫面中的差異，不等於動作錯誤。';
    result.items.forEach((item,i)=>{const p=document.createElement('p'),strong=document.createElement('strong');strong.textContent=(i+1)+'．'+item.name+'：';p.append(strong,document.createTextNode('兩段影片的 2D 角度平均相差約 '+item.difference+'°。'+(item.difference===0?'目前未觀察到角度差異，仍不能確認動作正確。':item.cue)));output.append(p)});
    const note=document.createElement('p');note.textContent='這是未經實測驗證的比較：系統以手腕移動選片並按時間比例對齊，不能確認動作類型或保證揮拍階段相同；拍攝角度、遮擋及不同來球都會影響結果。';output.append(note);
  }
  button.addEventListener('click',async()=>{
    if(!mineUrl||!refUrl){status.textContent='請先選擇你的影片和 Federer 參考影片。';return}
    if($('technique').value!=='forehand'){status.textContent='這版自動比較只支援正拍；其他技術尚在開發。';return}
    if(!window.Pose){status.textContent='動作模型載入失敗，請連上網路並重新整理。';return}
    button.disabled=mineFile.disabled=refFile.disabled=$('technique').disabled=true;output.replaceChildren();let analysisPose;
    try{
      if(typeof running!=='undefined'&&running&&typeof stop==='function')stop();
      if(typeof busy!=='undefined'){for(let i=0;busy&&i<50;i++)await new Promise(resolve=>setTimeout(resolve,100));if(busy)throw Error('先前的鏡頭尚未停止，請再試一次。')}
      if(typeof pose!=='undefined'&&pose){if(typeof pose.close==='function')await pose.close();pose=null}
      mine.pause();ref.pause();await prepare(mine);await prepare(ref);
      const holder={current:null};analysisPose=new window.Pose({locateFile:f=>'https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/'+f});
      analysisPose.setOptions({modelComplexity:0,smoothLandmarks:false,minDetectionConfidence:.6,minTrackingConfidence:.6});analysisPose.onResults(r=>{holder.current=r.poseLandmarks||null});
      const userFrames=await sample(mine,analysisPose,holder,'你的影片');
      if(typeof analysisPose.reset==='function')await analysisPose.reset();
      const refFrames=await sample(ref,analysisPose,holder,'Federer 參考影片');
      const result=window.TwoClipEngine.compare(userFrames,refFrames);show(result);
      if(result.status==='observed'){mine.currentTime=result.mineWindow[0];ref.currentTime=result.referenceWindow[0]}
    }catch(e){status.textContent='無法完成分析：'+(e.message||'請重新選擇影片。')}
    finally{if(analysisPose&&typeof analysisPose.close==='function')try{await analysisPose.close()}catch(_){}button.disabled=mineFile.disabled=refFile.disabled=$('technique').disabled=false}
  });
})();
