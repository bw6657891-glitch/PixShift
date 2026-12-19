"use strict";
const $ = id => document.getElementById(id);
const styles = [
  ["photo-abstract-editorial","极简","极简抽象","Editorial"],
  ["classical-painting","古画","中国古画","Classical"],
  ["american-comic","漫画","美式漫画","Comic"],
  ["oil-painting","油画","油画","Oil Painting"],
  ["watercolor","水彩","水彩","Watercolor"],
  ["analog-film","胶片","胶片摄影","Analog Film"]
];
let selected=3, original="", result=null, busy=false, comparing=false;
let available=location.protocol.startsWith("http") && !location.hostname.endsWith(".github.io");
const key="pixshift_history";
let entries=[];
try {
  entries=JSON.parse(localStorage.getItem(key)||"[]").filter(x=>/^https:\/\//.test(x.imageUrl)).slice(0,12);
} catch {}
function message(text){ $("status").textContent=text }
function refresh(){
  const [id,file,name,en]=styles[selected];
  const source=comparing?original:result?.imageUrl||original;
  $("art").src=source||file+".png";
  $("art").classList.toggle("fit",!!source);
  $("badge").textContent=comparing?"原图":result?"生成作品":original?"原图":"风格样例";
  $("caption").textContent=result?.styleName||name;
  $("art").alt=$("caption").textContent+" · "+$("badge").textContent;
  $("english").textContent=result?"PIXSHIFT  /  RESULT":"0"+(selected+1)+"   /   "+en.toUpperCase();
  $("remove").hidden=!original&&!result;
  $("compare").hidden=!original||!result;
  $("compare").textContent=comparing?"查看作品":"查看原图";
  $("arrows").hidden=!!result;
  $("download").hidden=!result;
  $("generate").disabled=!original||busy||!available;
  $("generate").querySelector("span").textContent=busy?"正在生成…":result&&original?"重新生成":"生成作品";
  for(const b of document.querySelectorAll("#styles button,#upload,#remove,#prev,#next,#history")) b.disabled=busy;
  [...$("styles").children].forEach((b,i)=>b.setAttribute("aria-pressed",String(i===selected)));
  message(busy?"请稍候，正在处理照片。":!available?"当前为预览模式，可浏览样例和上传原图。AI 生成需启动已配置密钥的服务。":original?"点击生成后，照片将发送至通义模型处理。":"选择照片后即可生成。");
}
function choose(i){
  if(busy)return;
  selected=(i+styles.length)%styles.length;
  result=null;comparing=false;refresh();
}
styles.forEach(([,file,name],i)=>{
  const b=document.createElement("button"), img=new Image();
  img.src=file+".png";img.alt="";
  b.append(img,name);b.onclick=()=>choose(i);
  $("styles").append(b);
});
$("next").onclick=()=>choose(selected+1);
$("prev").onclick=()=>choose(selected-1);
$("zoom").onclick=()=>{ $("large").src=$("art").src; $("viewer").showModal() };
$("compare").onclick=()=>{comparing=!comparing;refresh()};
function reset(){
  original="";result=null;comparing=false;
  $("filename").textContent="选择照片，或拖放到这里";
  $("details").textContent="JPG、PNG、WebP · 最大 15 MB";
  refresh();
}
$("remove").onclick=reset;
$("upload").onclick=()=>$("file").click();
$("file").onchange=e=>{load(e.target.files[0]);e.target.value=""};
for(const type of ["dragover","dragleave","drop"]){
  $("upload").addEventListener(type,e=>{
    e.preventDefault();
    $("upload").classList.toggle("over",type==="dragover");
    if(type==="drop")load(e.dataTransfer.files[0]);
  });
}
document.addEventListener("paste", e=>{if(!document.querySelector("dialog[open]"))load(e.clipboardData.files[0])});
async function load(file){
  if(!file||busy)return;
  if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>15*1024*1024)
    return message("请选择不超过 15 MB 的 JPG、PNG 或 WebP 图片。");
  busy=true;refresh();message("正在读取照片…");
  let bitmap,failed=false;
  try{
    bitmap=await createImageBitmap(file);
    const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
    const c=document.createElement("canvas");
    c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=c.getContext("2d");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bitmap,0,0,c.width,c.height);
    const data=c.toDataURL("image/jpeg",.88);
    if(!data.startsWith("data:image/jpeg"))throw Error();
    original=data;result=null;comparing=false;
    $("filename").textContent=file.name;
    $("details").textContent=bitmap.width+" × "+bitmap.height+" px · 点击更换";
  }catch{failed=true}
  finally{bitmap?.close();busy=false;refresh();if(failed)message("无法读取图片，请检查文件或更换照片。")}
}
function generationError(status,data={}){
  const code=String(data.code||"");
  const hint=code+" "+String(data.error||"");
  const reason=
    /Arrearage|InsufficientBalance|PrepaidBill|FreeTier|AllocationQuota/i.test(hint) || status===402 ? "模型账户余额或额度不足，请检查百炼控制台。":
    /InvalidApiKey|InvalidAccessKey|密钥未配置/i.test(hint) || status===401 ? "模型鉴权失败，请检查 Vercel 中的密钥和服务地域。":
    /DataInspection|ContentModeration|Inappropriate/i.test(hint) ? "图片或描述未通过内容审核，请更换素材。":
    /ModelNotFound|ModelAccess|AccessDenied/i.test(hint) || status===403 ? "请检查模型名称、地域和调用权限。":
    status===413 ? "图片上传后仍过大，请缩小尺寸或压缩后重试。":
    status===429 || /Throttling|RateLimit/i.test(hint) ? "模型请求过于频繁，请稍后重试。":
    status===504 || /timeout|timed out/i.test(hint) ? "生成超时，请先确认本次请求状态。":
    status===400 || /InvalidParameter/i.test(hint) ? "图片或生成参数不符合模型要求，请检查文件和参数。":
    status===404 ? "未找到生成接口，请使用 Vercel 站点。":
    "生成服务未返回可用图片，请查看 Vercel 运行日志。";
  const ref=[status,code,data.request_id].filter(v=>v&&/^[\w.-]{1,80}$/.test(v)).join(" · ");
  return reason+"（"+ref+"）";
}
$("generate").onclick=async()=>{
  if(!original||busy||!available)return;
  busy=true;refresh();let error="";
  try{
    const res=await fetch("/api/dunhuang-render",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({style_id:styles[selected][0],image_base64:original}),signal:AbortSignal.timeout(75000)});
    const data=await res.json().catch(()=>null);
    if(!res.ok||!data?.success||!/^https:\/\//.test(data.imageUrl))throw Error(generationError(res.status,data||{}));
    result={imageUrl:data.imageUrl,styleName:styles[selected][2],timestamp:new Date().toISOString()};
    comparing=false;entries.unshift(result);entries=entries.slice(0,12);save();
    $("art").scrollIntoView({block:"center",behavior:"smooth"});
  }catch(e){error=e.name==="TimeoutError"?"生成超时，请稍后重试。":e instanceof TypeError?"连接失败，请检查网络。":e.message}
  finally{busy=false;refresh();if(error)message(error)}
};
$("art").onerror=()=>message("图片加载失败，作品链接可能已过期。");
$("download").onclick=async()=>{
  const url=result?.imageUrl;if(!url)return;
  const a=document.createElement("a");
  try{
    const r=await fetch(url);if(!r.ok)throw Error();
    const blob=await r.blob();if(!blob.type.startsWith("image/"))throw Error();
    a.href=URL.createObjectURL(blob);a.download="PixShift-"+Date.now()+"."+blob.type.split("/")[1];
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }catch{a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.click();message("请在新页面中保存图片。")}
};
function save(){
  try{localStorage.setItem(key,JSON.stringify(entries))}
  catch{$("records").querySelector("p").textContent="浏览器存储不可用，记录仅在当前页面保留。"}
}
function historyList(){
  $("list").replaceChildren();$("clear").hidden=!entries.length;
  if(!entries.length)$("list").textContent="还没有作品";
  entries.forEach((item,i)=>{
    const row=document.createElement("div"),img=new Image(),open=document.createElement("button"),del=document.createElement("button");
    img.src=item.imageUrl;img.alt="作品";img.referrerPolicy="no-referrer";
    open.textContent=item.styleName+" · "+new Date(item.timestamp).toLocaleDateString();
    open.onclick=()=>{reset();result=item;selected=Math.max(0,styles.findIndex(s=>s[2]===item.styleName));refresh();$("records").close()};
    del.textContent="删除";del.onclick=()=>{entries.splice(i,1);save();historyList()};
    row.append(img,open,del);$("list").append(row);
  });
}
$("history").onclick=()=>{historyList();$("records").showModal()};
$("clear").onclick=()=>{if(confirm("清空此浏览器中的所有创作记录？")){entries=[];save();historyList()}};
refresh();
if(available)fetch("/api/dunhuang-render").then(r=>{
  available=r.ok&&!!r.headers.get("Content-Type")?.includes("application/json");
  if(!busy)refresh();
}).catch(()=>{available=false;if(!busy)refresh()});
