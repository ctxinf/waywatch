import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
const bytes=n=>{
 if(n==null)return '—'
 const k=Math.max(0,Math.min(5,Math.floor(Math.log2(n||1)/10)))
 return +(n/1024**k).toFixed(2)+' '+['B','KiB','MiB','GiB','TiB','PiB'][k]
}
const clock=t=>new Date(t).toLocaleTimeString('zh-CN',{hour12:false})
const duration=s=>s%3600===0?s/3600+' 小时':s%60===0?s/60+' 分钟':s+' 秒'
const seconds=n=>n==null?'—':(n/1e6).toFixed(1)+' s'
const rate=n=>n==null?'—':bytes(n)+'/s'
const percent=n=>n==null?'—':n.toFixed(2)+'%'
function Chart({title,rows,series,format,children,start,end,interval}){
 const [hover,set]=useState(null)
 const peak=rows.reduce((m,r)=>Math.max(m,...series.map(([k])=>r[k]??-1)),-1)
 const max=peak||1
 const x=r=>500*(r.t-start)/(end-start)
 const picked=hover==null?null:rows.reduce((a,r)=>!a||Math.abs(x(r)-hover)<Math.abs(x(a)-hover)?r:a,null)
 const cur=picked||rows.at(-1)||{}
 return <figure><header style={{border:0,padding:0}}><h2>{title}</h2><small>{picked?clock(picked.t):'范围峰值 '+format(peak<0?null:peak)}</small></header>
 <h3>{series.map(([k,color,label])=><span key={k} style={{color}}><i>{label} </i>{format(cur[k])} </span>)}</h3>
 <svg viewBox="0 0 500 104" preserveAspectRatio="none" onPointerMove={e=>set(500*(e.clientX-e.currentTarget.getBoundingClientRect().left)/e.currentTarget.clientWidth)} onPointerLeave={()=>set(null)}>
 {[4,36,68,100].map(y=><path key={y} d={'M0 '+y+'H500'} stroke="#2b3644" strokeDasharray="4 4"/>)}
 {series.map(([k,color])=>{
 let d='',prev
 for(const r of rows){
 if(r[k]==null){prev=null;continue}
 d+=(prev&&prev.id===r.id&&r.t-prev.t<interval*1800?'L':'M')+x(r).toFixed(2)+' '+(99-94*r[k]/max).toFixed(2)+'h0.1'
 prev=r
 }
 return <path key={k} d={d} stroke={color} fill="none" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
 })}
 {picked&&<path d={'M'+x(picked)+' 0v104'} stroke="#fff"/>}
 </svg><header style={{border:0,padding:0}}><small>{clock(start)}</small><small>{clock(end)}</small></header><aside>{children}</aside></figure>
}
function App(){
 const [metric,metricSet]=useState("mem")
 const [data,update]=useState(),[error,fail]=useState(false),[range,choose]=useState(300)
 useEffect(()=>{
 let timer
 async function poll(){
 let delay=2000
 try{
 const d=await (await fetch('/api',{signal:AbortSignal.timeout(8000)})).json()
 update(d);fail(false);delay=d.interval*1000
 }catch{fail(true)}
 timer=setTimeout(poll,delay)
 }
 poll();return ()=>clearTimeout(timer)
 },[])
 if(!data)return <p>{error?'连接失败，正在重试…':'正在连接…'}</p>
 const {samples,interval,history}=data
 const s=samples.at(-1)||{},end=s.t||Date.now(),span=Math.min(history,range<interval?history:range),start=end-span*1000
 const rows=[]
 samples.forEach((r,i)=>{
 if(r.t<start)return
 const p=samples[i-1],dt=r.t-p?.t
 const diff=k=>p&&r.id===p.id&&dt>0&&dt<interval*1800&&r[k]!=null&&p[k]!=null&&r[k]>=p[k]?(r[k]-p[k])/dt:null
 const cpu=diff('cpu'),read=diff('read'),write=diff('write')
 rows.push({...r,pct:cpu==null?null:cpu/10,rx:read==null?null:read*1000,tx:write==null?null:write*1000})
 })
 const props={rows,start,end,interval}
 return <><header><h1><strong>⌁ Waywatch</strong>　Waydroid 资源监控</h1><b>{error?'连接中断':({running:'🟢 运行中',offline:'⚪ 未启动',frozen:'❄ 已冻结',unknown:'状态未知'})[s.state]||'等待采样'}</b></header>
 <section><span>每 {duration(interval)}采样　·　保留 {duration(history)}　·　更新于 {clock(end)}</span>
 <select aria-label="历史范围" value={span} onChange={e=>choose(+e.target.value)}>{[60,300,900,3600,21600,86400,history].filter(v=>v===history||v<history&&v>=interval).filter((v,i,a)=>a.indexOf(v)===i).map(v=><option key={v} value={v}>最近 {duration(v)}</option>)}</select></section>
 {error?<p>正在重连，当前显示最后一次采样。</p>:s.state==='offline'?<p>未检测到活动容器。Waydroid 启动后将自动恢复采样。</p>:s.state==='unknown'?<p>无法确认容器状态，请检查 cgroup 读取权限。</p>:null}
 <article>
 <Chart {...props} title={<select aria-label="内存指标" value={metric} onChange={e=>metricSet(e.target.value)}>{Object.entries({mem:'内存',peak:'容器峰值',swap:'Swap',anon:'匿名内存',file:'文件内存',kernel:'内核内存'}).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>} series={[[metric,'#51ddbe']]} format={bytes}>
 <span>当前 {bytes(s.mem)}</span><span>容器峰值 {bytes(s.peak)}</span><span>Swap {bytes(s.swap)}</span><span>匿名 {bytes(s.anon)}</span><span>文件 {bytes(s.file)}</span><span>内核 {bytes(s.kernel)}</span></Chart>
 <Chart {...props} title="CPU 使用率" series={[['pct','#8bbaff']]} format={percent}><span>累计 {seconds(s.cpu)}</span><span>用户 {seconds(s.user)}</span><span>系统 {seconds(s.system)}</span></Chart>
 <Chart {...props} title="磁盘 I/O" series={[['rx','#c2a0ff','读'],['tx','#ffbb79','写']]} format={rate}><span>累计读取 {bytes(s.read)}</span><span>累计写入 {bytes(s.write)}</span></Chart>
 <Chart {...props} title="任务数" series={[['tasks','#f2c678']]} format={n=>n??'—'}><span>含线程</span><span>当前窗口 {rows.length} 个采样点</span></Chart>
 </article><footer>lxc.payload.waydroid　·　CPU 100% 代表一个核心　·　I/O 汇总所有设备　·　缺失数据留空</footer></>
}
createRoot(document.querySelector('main')).render(<App/>)
