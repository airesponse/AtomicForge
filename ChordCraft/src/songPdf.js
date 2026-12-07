// Use the same PDF library as Chord Playground. Native printing also works offline.
let loading;
function pdfLibrary(){
 if(window.jspdf)return Promise.resolve(window.jspdf.jsPDF);
 if(!loading)loading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
  script.onload=()=>resolve(window.jspdf.jsPDF);
  script.onerror=()=>{loading=null;script.remove();reject(new Error('PDF library unavailable'))};
  document.head.append(script);
 });
 return loading;
}
async function imageCanvas(src){
 const img=new Image();img.src=src;await img.decode();
 const canvas=document.createElement('canvas');
 const scale=src.startsWith('data:image/svg')?3:1;
 canvas.width=img.naturalWidth*scale;canvas.height=img.naturalHeight*scale;
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);return canvas;
}
export async function songPdf(title,meta,cards){
 const PDF=await pdfLibrary(),pdf=new PDF({unit:'pt',format:'letter',compress:true});
 let y=0;
 // Rasterize text with the system font so accidentals and user titles survive PDF export.
 function line(text,size,bold=false){
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=(size+9)*2;
  const ctx=canvas.getContext('2d');ctx.scale(2,2);ctx.fillStyle='#142119';ctx.font=(bold?'bold ':'')+size+'px sans-serif';
  ctx.fillText(text,0,size,540);pdf.addImage(canvas,'PNG',36,y,540,size+9);y+=size+9;
 }
 function header(){y=30;line(title||'Untitled song',23,true);line(meta,11);y+=8}
 header();
 for(let i=0;i<cards.length;i++){
  const c=cards[i],img=await imageCanvas(c.image);
  const wide=img.width/img.height>2, width=Math.min(wide?530:175,245*img.width/img.height),height=width*img.height/img.width;
  const newSection=!i||c.section!==cards[i-1].section;
  let newPage=false;
  if(y+height+60>755){pdf.addPage();header();newPage=true}
  if(newSection||newPage)line(c.section||'Progression',15,true);
  line((i+1)+'. '+c.name+' · '+c.bars+(c.bars===1?' bar':' bars'),12);
  pdf.addImage(img,wide?'JPEG':'PNG',36,y,width,height);y+=height+10;
 }
 pdf.save((title.trim()||'ChordCraft').replace(/[/\\:*?"<>|]/g,'-')+'.pdf');
}
