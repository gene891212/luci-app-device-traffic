// Run the real shell commands against isolated fixtures, never router data.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const cp=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'traffic-history-test-'));
const source=path.join(root,'package/luci-app-device-traffic/files/usr/bin');
const data=path.join(tmp,'data'),run=path.join(tmp,'run');
fs.mkdirSync(data);fs.mkdirSync(run);
const stub=path.join(tmp,'functions.sh');
fs.writeFileSync(stub,`config_load() { :; }
config_get() { if [ "$1" = DATA_DIR ]; then export "$1=${data}"; else export "$1=$4"; fi; }
`);
function command(name,args){
 const script=path.join(tmp,name);
 if(!fs.existsSync(script))fs.writeFileSync(script,fs.readFileSync(path.join(source,name),'utf8')
  .replace('. /lib/functions.sh',`. ${stub}`)
  .replace('RUN=/tmp/traffic-monitor',`RUN=${run}`));
 const result=cp.spawnSync('sh',[script,...args],{encoding:'utf8',env:{...process.env,TZ:'UTC'}});
 assert.equal(result.status,0,result.stderr||result.stdout);
 return result.stdout;
}
try {
 const now=Math.floor(Date.now()/1000),day=new Date(now*1000).toISOString().slice(0,10);
 const mac='02:00:00:00:00:01';
 fs.writeFileSync(path.join(run,'spool'),`${now}\t${mac}\t1000\t500\n`);
 fs.writeFileSync(path.join(run,'spool.proto'),
  `${now}\t${mac}\tMicrosoft RDP\t0\t66\n`.repeat(2)+
  `${now}\t${mac}\tDNS over TLS\t200\t300\n`+
  `${now}\t${mac}\tHTTPS\t10\t20\n`);
 command('traffic-monitor-collect',['--flush']);
 const protoFile=path.join(data,`${day}.proto.tsv`);
 const rows=fs.readFileSync(protoFile,'utf8').trim().split('\n').map(row=>row.split('\t'));
 assert(rows.every(row=>row.length===5),'Flush must preserve spaces inside protocol names');
 assert.equal(rows.find(row=>row[2]==='Microsoft RDP')[4],'132','Flush must aggregate intact names');
 const query=(mac='',protocol='',hide='')=>JSON.parse(command('traffic-monitor-query',['24','160',mac,protocol,String(now),hide]));
 let result=query();
 assert.equal(result.discarded.count,0);
 assert.equal(result.protocols.find(row=>row.name==='DNS over TLS').rx,200);
 // Old files split protocol-name spaces into tabs. Read them without rewriting.
 fs.appendFileSync(protoFile,`${now}\t${mac}\tMicrosoft\tRDP\t0\t132\n`+
  `${now}\t${mac}\tDNS\tover\tTLS\t400\t500\n`);
 fs.writeFileSync(path.join(run,'spool.proto'),`${now}\t${mac}\tDNS over TLS\t100\t200\n`);
 result=query();
 assert.equal(result.discarded.count,0,'A six-field protocol row is not a discarded sample');
 assert.deepEqual(result.devices.map(({rx,tx})=>[rx,tx]),[[1000,500]],'Device totals must remain unchanged');
 assert.equal(result.protocols.find(row=>row.name==='Microsoft RDP').tx,264);
 const dns=result.protocols.find(row=>row.name==='DNS over TLS');
 assert.equal(dns.rx,700);assert.equal(dns.tx,1000);
 result=query(mac);
 assert.equal(result.series['Microsoft RDP'].tx.reduce((a,b)=>a+b,0),264);
 result=query('','DNS over TLS');
 assert.equal(result.devices[0].rx,700);assert.equal(result.devices[0].tx,1000);
 result=query(mac,'','Microsoft RDP');
 assert(!result.series['Microsoft RDP']);
 // Real rejections still count, whether persisted or waiting in the RAM spool.
 fs.writeFileSync(path.join(data,`${day}.suspect.tsv`),`${now}\t${mac}\t800000000000\t0\t60\t75000000000\n`);
 fs.writeFileSync(path.join(run,'spool.suspect'),`${now}\t${mac}\t900000000000\t0\t60\t75000000000\n`);
 result=query();assert.equal(result.discarded.count,2);assert.equal(result.discarded.devices,1);
 assert.equal(result.protocols.find(row=>row.name==='DNS over TLS').rx,700);
 console.log('History checks passed: lossless flush, legacy protocol recovery, filters and real discarded samples.');
} finally { fs.rmSync(tmp,{recursive:true,force:true}); }
