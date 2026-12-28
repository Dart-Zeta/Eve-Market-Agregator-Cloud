// Spreadsheet file (.xlsx) made in the browser from the lines on screen: nothing is sent anywhere and no library is used.
// Numbers are numbers and dates are dates, so the file reads the same whatever the language of the computer. Texts are written as texts: a name starting with "=" is never a formula.
const sheet=(()=>{
 const bytes=text=>new TextEncoder().encode(text),head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',main='http://schemas.openxmlformats.org/spreadsheetml/2006/main',office='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pack='http://schemas.openxmlformats.org/package/2006/'
 // Characters XML refuses are left out. A cell holds 32,767 characters at most.
 const safe=x=>String(x).slice(0,32767).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])
 const letters=n=>{let out='';for(n++;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out}
 // Styles of the cells, in the order of the file below.
 const styles={text:0,head:1,count:2,isk:3,date:4},most=1048575
 const cell=(ref,value,kind)=>value==null||value===''?'':kind==='text'||kind==='head'||typeof value!=='number'?`<c r="${ref}" t="inlineStr" s="${kind==='head'?1:0}"><is><t xml:space="preserve">${safe(value)}</t></is></c>`:Number.isFinite(value)?`<c r="${ref}" s="${styles[kind]}"><v>${value}</v></c>`:''
 // columns: [title, kind, width]. Rows: arrays of values in the same order.
 function page({columns,rows,plain}){
  const line=(values,n,kind)=>`<row r="${n}">${values.map((v,i)=>cell(letters(i)+n,v,kind||columns[i][1])).join('')}</row>`,list=rows.slice(0,most),last=letters(columns.length-1)+(list.length+1)
  return head+`<worksheet xmlns="${main}">`+(plain?'':'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>')+
   `<cols>${columns.map(([,,width],i)=>`<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetData>${plain?'':line(columns.map(c=>c[0]),1,'head')}${list.map((r,i)=>line(r,i+(plain?1:2))).join('')}</sheetData>${plain?'':`<autoFilter ref="A1:${last}"/>`}</worksheet>`
 }
 const crcs=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n>>>0})
 const crc=data=>{let c=0xffffffff;for(const b of data)c=crcs[(c^b)&255]^c>>>8;return (c^0xffffffff)>>>0}
 // Smaller file where the browser can compress; the file is as good without.
 async function squeeze(data){
  try{return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())}catch{return null}
 }
 async function zip(files){
  const parts=[],index=[];let at=0
  for(const [name,text] of files){
   const data=bytes(text),small=await squeeze(data),body=small||data,path=bytes(name),sum=crc(data)
   // Same fields in both headers: version, flags (names in UTF-8), method, time, date (1 January 1980), sum, sizes, length of the name.
   const fields=v=>{const x=[[2,20],[2,0x800],[2,small?8:0],[2,0],[2,33],[4,sum],[4,body.length],[4,data.length],[2,path.length],[2,0]];let o=v.start;for(const [size,value] of x){if(size===2)v.view.setUint16(o,value,true);else v.view.setUint32(o,value,true);o+=size}}
   const local=new Uint8Array(30),a=new DataView(local.buffer);a.setUint32(0,0x04034b50,true);fields({view:a,start:4})
   const entry=new Uint8Array(46),b=new DataView(entry.buffer);b.setUint32(0,0x02014b50,true);b.setUint16(4,20,true);fields({view:b,start:6});b.setUint32(42,at,true)
   parts.push(local,path,body);index.push(entry,path);at+=30+path.length+body.length
  }
  const size=index.reduce((n,x)=>n+x.length,0),end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,size,true);v.setUint32(16,at,true)
  return new Blob([...parts,...index,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
 }
 // pages: [{name, columns, rows, plain}]. plain: a list without a header.
 function make(pages){
  // Excel refuses some characters and long names.
  const names=pages.map((p,i)=>safe(p.name.replace(/[\\/?*[\]:']/g,' ').trim().slice(0,31))||'EMA '+(i+1))
  return zip([
   ['[Content_Types].xml',head+`<Types xmlns="${pack}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${pages.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
   ['_rels/.rels',head+`<Relationships xmlns="${pack}relationships"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
   ['xl/workbook.xml',head+`<workbook xmlns="${main}" xmlns:r="${office}"><sheets>${names.map((n,i)=>`<sheet name="${n}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
   ['xl/_rels/workbook.xml.rels',head+`<Relationships xmlns="${pack}relationships">${pages.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${office}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${pages.length+1}" Type="${office}/styles" Target="styles.xml"/></Relationships>`],
   ['xl/styles.xml',head+`<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd\\ hh:mm:ss"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
   ...pages.map((p,i)=>[`xl/worksheets/sheet${i+1}.xml`,page(p)])])
 }
 return {make}
})()
