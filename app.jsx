import React, { useEffect, useId, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'

// Minimal i18n: zh / en dictionaries, browser language by default,
// manual toggle persisted in localStorage.
const STRINGS = {
  zh: {
    title: 'Waywatch — Waydroid 监控',
    hour: '小时', minute: '分钟', second: '秒', peak: '峰值',
    tabAll: '全部面板', tabMemory: '内存', tabIo: '磁盘 I/O', tabTasks: '任务',
    running: '运行中', frozen: '已冻结', offline: '未启动', unknown: '状态未知',
    connFail: '无法连接到监控服务，正在自动重试…', connecting: '正在连接到本地监控服务…',
    connLost: '连接中断', waiting: '等待采样',
    cpuTitle: 'CPU 使用率', cpuDesc: '100% 代表占满单个逻辑核心',
    total: '总计', userMode: '用户态', kernelMode: '内核态',
    cumulative: '累计', user: '用户', system: '系统',
    memTitle: '内存使用', memDesc: 'memory.current 与容器历史峰值',
    curMem: '当前内存', containerPeak: '容器峰值', current: '当前',
    memCompTitle: '内存构成', memCompDesc: '匿名内存、文件缓存与内核内存分布',
    anon: '匿名内存', fileCache: '文件缓存', kernelMem: '内核内存',
    anonShort: '匿名', fileShort: '文件', kernelShort: '内核',
    swapTitle: 'Swap 使用', swapDesc: 'memory.swap.current 交换空间占用',
    curSwap: '当前 Swap', memShare: '内存占比',
    ioTitle: '磁盘 I/O', ioDesc: '所有块设备读取与写入吞吐率',
    read: '读取', write: '写入', totalRead: '累计读取', totalWrite: '累计写入',
    tasksTitle: '任务与线程', tasksDesc: 'pids.current 活动进程及线程总数',
    taskCount: '任务数', windowSamples: '窗口采样点',
    sampleEvery: '每 {v} 采样', updated: '更新 {v}',
    toLight: '切换到浅色模式', toDark: '切换到深色模式',
    bannerErr: '连接中断，正在自动重连，当前展示最后一次成功采样的数据。',
    bannerOffline: '未检测到活动容器。Waydroid 启动后将自动恢复实时采样。',
    bannerUnknown: '无法确认容器状态，请检查 cgroup v2 目录的读取权限。',
    overview: '实时概览', perCore: '100% / 核', memUsage: '内存占用',
    readWrite: '读 / 写', totalReadShort: '总读', totalWriteShort: '总写',
    activeTasks: '活动任务', withThreads: '含线程',
    retain: '保留', windowPoints: '窗口 {v} 点',
    viewLabel: '监控视图', rangeLabel: '时间范围', lastRange: '最近 {v}',
    toSingle: '切换为单列布局', toGrid: '切换为双列网格',
    footerMeta: '采样间隔 {a} · 保留 {b}',
    footerNote: 'CPU 100% = 1 核心 · I/O 汇总所有设备 · 缺失数据留空',
  },
  en: {
    title: 'Waywatch — Waydroid monitor',
    hour: 'h', minute: 'min', second: 's', peak: 'Peak',
    tabAll: 'All panels', tabMemory: 'Memory', tabIo: 'Disk I/O', tabTasks: 'Tasks',
    running: 'Running', frozen: 'Frozen', offline: 'Not started', unknown: 'Unknown',
    connFail: 'Cannot reach the monitor service, retrying…', connecting: 'Connecting to the local monitor service…',
    connLost: 'Disconnected', waiting: 'Waiting for samples',
    cpuTitle: 'CPU usage', cpuDesc: '100% is one full logical core',
    total: 'Total', userMode: 'User', kernelMode: 'Kernel',
    cumulative: 'Total', user: 'User', system: 'System',
    memTitle: 'Memory', memDesc: 'memory.current and container peak',
    curMem: 'Current memory', containerPeak: 'Container peak', current: 'Current',
    memCompTitle: 'Memory breakdown', memCompDesc: 'Anonymous, file cache and kernel memory',
    anon: 'Anonymous', fileCache: 'File cache', kernelMem: 'Kernel',
    anonShort: 'Anon', fileShort: 'File', kernelShort: 'Kernel',
    swapTitle: 'Swap', swapDesc: 'memory.swap.current usage',
    curSwap: 'Current Swap', memShare: 'Share of memory',
    ioTitle: 'Disk I/O', ioDesc: 'Read and write throughput across all block devices',
    read: 'Read', write: 'Write', totalRead: 'Total read', totalWrite: 'Total written',
    tasksTitle: 'Tasks and threads', tasksDesc: 'pids.current process and thread count',
    taskCount: 'Tasks', windowSamples: 'Samples in window',
    sampleEvery: 'Every {v}', updated: 'Updated {v}',
    toLight: 'Switch to light mode', toDark: 'Switch to dark mode',
    bannerErr: 'Connection lost, reconnecting. Showing the last successful sample.',
    bannerOffline: 'No active container detected. Sampling resumes when Waydroid starts.',
    bannerUnknown: 'Cannot confirm container state. Check read access to the cgroup v2 directory.',
    overview: 'Live overview', perCore: '100% / core', memUsage: 'Memory',
    readWrite: 'Read / Write', totalReadShort: 'Read', totalWriteShort: 'Written',
    activeTasks: 'Active tasks', withThreads: 'incl. threads',
    retain: 'Retain', windowPoints: 'Window {v} pts',
    viewLabel: 'Monitor view', rangeLabel: 'Time range', lastRange: 'Last {v}',
    toSingle: 'Switch to single column', toGrid: 'Switch to two-column grid',
    footerMeta: 'Interval {a} · Retain {b}',
    footerNote: 'CPU 100% = 1 core · I/O sums all devices · Missing data left blank',
  },
}

let lang = (() => {
  try {
    const saved = localStorage.getItem('waywatch-lang')
    if (saved === 'zh' || saved === 'en') return saved
  } catch {}
  return navigator.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en'
})()

const t = (key, vars) => {
  let s = STRINGS[lang][key] ?? key
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v)
  return s
}

const applyLang = () => {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  document.title = t('title')
}
applyLang()

const UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']

const bytes = (n, decimals = 2) => {
  if (n == null || !Number.isFinite(n)) return '—'
  if (n === 0) return '0 B'
  const k = Math.max(0, Math.min(5, Math.floor(Math.log2(Math.abs(n)) / 10)))
  const v = n / 1024 ** k
  const d = k === 0 ? 0 : v >= 100 ? 0 : v >= 10 ? Math.min(1, decimals) : decimals
  return `${+v.toFixed(d)} ${UNITS[k]}`
}

const rate = (n, d = 2) => (n == null ? '—' : `${bytes(n, d)}/s`)
const percent = (n, d = 2) => (n == null ? '—' : `${n.toFixed(d)}%`)
const seconds = n => (n == null ? '—' : `${(n / 1e6).toFixed(1)} s`)
const count = n => (n == null ? '—' : String(Math.round(n)))

const clock = ts => new Date(ts).toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en-GB', { hour12: false })
const clockAxis = (t, span) => {
  const d = new Date(t)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return span >= 3600 ? `${hh}:${mm}` : `${hh}:${mm}:${ss}`
}

const durationLabel = s =>
  s % 3600 === 0 ? `${s / 3600} ${t('hour')}` : s % 60 === 0 ? `${s / 60} ${t('minute')}` : `${s} ${t('second')}`

const durationShort = s =>
  s % 3600 === 0 ? `${s / 3600}h` : s % 60 === 0 ? `${s / 60}m` : `${s}s`

function niceCeil(peak, kind) {
  if (peak <= 0 || !Number.isFinite(peak)) {
    if (kind === 'percent') return 100
    if (kind === 'count') return 10
    return 1024
  }
  const target = peak * 1.12
  if (kind === 'bytes') {
    const k = Math.max(0, Math.min(5, Math.floor(Math.log2(target) / 10)))
    const base = 1024 ** k
    const norm = target / base
    const steps = [1, 2, 4, 5, 8, 10, 16, 20, 25, 32, 50, 64, 100, 128, 200, 256, 512, 1024]
    const step = steps.find(s => s >= norm) || Math.ceil(norm)
    return step * base
  }
  const exp = 10 ** Math.floor(Math.log10(target))
  const norm = target / exp
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10
  const val = step * exp
  if (kind === 'count') return Math.max(4, Math.ceil(val))
  return val
}

function useElementWidth(ref) {
  const [width, setWidth] = useState(560)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const w = Math.floor(el.getBoundingClientRect().width)
      if (w > 0) setWidth(w)
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return width
}

function ChartCard({
  id,
  title,
  description,
  rows,
  series,
  kind,
  format,
  axisFormat,
  start,
  end,
  span,
  interval,
  hoverTime,
  activeChart,
  onHover,
  footer,
}) {
  const wrapRef = useRef(null)
  const uid = useId().replace(/:/g, '')
  const width = useElementWidth(wrapRef)
  const height = 176
  const padL = 62
  const padR = 12
  const padT = 10
  const padB = 24
  const plotW = Math.max(100, width - padL - padR)
  const plotH = height - padT - padB
  const spanMs = Math.max(1, end - start)

  const peak = rows.reduce(
    (m, r) => Math.max(m, ...series.map(s => (r[s.key] == null ? -1 : r[s.key]))),
    -1
  )
  const maxVal = niceCeil(peak < 0 ? 0 : peak, kind)

  const xOf = t => padL + (plotW * (t - start)) / spanMs
  const yOf = v => padT + plotH - (plotH * Math.max(0, v)) / maxVal

  let picked = null
  if (hoverTime != null && rows.length > 0) {
    picked = rows.reduce(
      (best, r) => (!best || Math.abs(r.t - hoverTime) < Math.abs(best.t - hoverTime) ? r : best),
      null
    )
  }
  const latest = rows.at(-1) || {}
  const displayRow = picked || latest

  const yTicks = [0, 0.5, 1].map(f => ({
    val: maxVal * f,
    y: padT + plotH * (1 - f),
  }))

  const xTickCount = width < 380 ? 3 : 5
  const xTicks = Array.from({ length: xTickCount }, (_, i) => {
    const f = i / (xTickCount - 1)
    const t = start + spanMs * f
    return { t, x: padL + plotW * f }
  })

  const buildSegments = key => {
    const segs = []
    let pts = []
    let prev = null
    for (const r of rows) {
      const v = r[key]
      if (v == null) {
        if (pts.length) segs.push(pts)
        pts = []
        prev = null
        continue
      }
      const gap = prev && (prev.id !== r.id || r.t - prev.t >= interval * 1800)
      if (gap && pts.length) {
        segs.push(pts)
        pts = []
      }
      pts.push([xOf(r.t), yOf(v)])
      prev = r
    }
    if (pts.length) segs.push(pts)
    return segs
  }

  const handleMove = e => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    const clamped = Math.max(padL, Math.min(padL + plotW, px))
    const t = start + ((clamped - padL) / plotW) * spanMs
    onHover(t, id)
  }

  const pickedX = picked ? xOf(picked.t) : null
  const showTooltip = activeChart === id && picked != null
  const tooltipOnLeft = pickedX != null && pickedX > padL + plotW * 0.58

  return (
    <section className="card">
      <div className="card-head">
        <div className="card-title-wrap">
          <h2 className="card-title">{title}</h2>
          {description && <div className="card-desc">{description}</div>}
        </div>
        <span className="card-peak mono">
          {picked ? clock(picked.t) : `${t('peak')} ${format(peak < 0 ? null : peak)}`}
        </span>
      </div>

      <div className="legend-row">
        {series.map(s => (
          <div className="legend-item" key={s.key}>
            <span className="legend-dot" style={{ background: s.color }} />
            <span className="legend-name">{s.label}</span>
            <span className="legend-val mono">{format(displayRow[s.key])}</span>
          </div>
        ))}
      </div>

      <div className="chart-wrap" ref={wrapRef}>
        <svg
          className="chart-svg"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          onPointerMove={handleMove}
          onPointerLeave={() => onHover(null, null)}
        >
          <defs>
            {series.map(s => (
              <linearGradient key={s.key} id={`grad-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={s.dashed ? 0.04 : 0.16} />
                <stop offset="100%" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>

          {yTicks.map((tk, i) => (
            <g key={i}>
              <line className="grid-line" x1={padL} y1={tk.y} x2={padL + plotW} y2={tk.y} />
              <text className="axis-text" x={padL - 8} y={tk.y + 3.5} textAnchor="end">
                {axisFormat(tk.val)}
              </text>
            </g>
          ))}

          {xTicks.map((tk, i) => (
            <text
              key={i}
              className="axis-text"
              x={tk.x}
              y={height - 5}
              textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}
            >
              {clockAxis(tk.t, span)}
            </text>
          ))}

          {series.map(s => {
            const segs = buildSegments(s.key)
            return (
              <g key={s.key}>
                {segs.map((pts, idx) => {
                  if (pts.length === 1) {
                    return (
                      <circle
                        key={idx}
                        cx={pts[0][0]}
                        cy={pts[0][1]}
                        r="2.2"
                        fill={s.color}
                      />
                    )
                  }
                  const lineD = pts
                    .map(([px, py], j) => `${j === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)}`)
                    .join(' ')
                  const areaD = `${lineD} L${pts[pts.length - 1][0].toFixed(1)} ${(padT + plotH).toFixed(1)} L${pts[0][0].toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
                  return (
                    <g key={idx}>
                      {!s.dashed && <path d={areaD} fill={`url(#grad-${uid}-${s.key})`} />}
                      <path
                        d={lineD}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={s.dashed ? 1.4 : 1.75}
                        strokeDasharray={s.dashed ? '4 3' : undefined}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    </g>
                  )
                })}
              </g>
            )
          })}

          {pickedX != null && (
            <g>
              <line className="crosshair" x1={pickedX} y1={padT} x2={pickedX} y2={padT + plotH} />
              {series.map(s =>
                picked[s.key] != null ? (
                  <circle
                    key={s.key}
                    cx={pickedX}
                    cy={yOf(picked[s.key])}
                    r="3.5"
                    fill={s.color}
                    stroke="var(--surface)"
                    strokeWidth="1.5"
                  />
                ) : null
              )}
            </g>
          )}
        </svg>

        {showTooltip && (
          <div
            className="tooltip"
            style={
              tooltipOnLeft
                ? { right: `${Math.max(10, width - pickedX + 12)}px` }
                : { left: `${Math.min(width - 168, pickedX + 12)}px` }
            }
          >
            <div className="tooltip-time mono">{clock(picked.t)}</div>
            {series.map(s => (
              <div className="tooltip-row" key={s.key}>
                <span className="tooltip-label">
                  <span className="legend-dot" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="tooltip-val mono">{format(picked[s.key])}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {footer && <div className="card-foot">{footer}</div>}
    </section>
  )
}

const TABS = [
  { id: 'all', labelKey: 'tabAll' },
  { id: 'cpu', label: 'CPU' },
  { id: 'memory', labelKey: 'tabMemory' },
  { id: 'io', labelKey: 'tabIo' },
  { id: 'tasks', labelKey: 'tabTasks' },
]

const STATE_META = {
  running: { labelKey: 'running', cls: 'status-running' },
  frozen: { labelKey: 'frozen', cls: 'status-frozen' },
  offline: { labelKey: 'offline', cls: 'status-offline' },
  unknown: { labelKey: 'unknown', cls: 'status-unknown' },
}

function LanguagesIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 8 6 6" />
      <path d="m4 14 6-6 2-3" />
      <path d="M2 5h12" />
      <path d="M7 2h1" />
      <path d="m22 22-5-10-5 10" />
      <path d="M14 18h6" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  )
}

function GridIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  )
}

function StackIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="6" rx="1" />
      <rect x="3" y="14" width="18" height="6" rx="1" />
    </svg>
  )
}

function App() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [range, setRange] = useState(300)
  const [tab, setTab] = useState('all')
  const [cols, setCols] = useState(2)
  const [hover, setHover] = useState({ t: null, chart: null })
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const [, setLangTick] = useState(0)
  const [langMenu, setLangMenu] = useState(false)
  const langRef = useRef(null)

  const selectLang = next => {
    lang = next
    try { localStorage.setItem('waywatch-lang', lang) } catch {}
    applyLang()
    setLangMenu(false)
    setLangTick(n => n + 1)
  }

  useEffect(() => {
    if (!langMenu) return
    const close = e => { if (!langRef.current?.contains(e.target)) setLangMenu(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [langMenu])

  const toggleTheme = () => {
    setDark(prev => {
      const next = !prev
      document.documentElement.classList.toggle('dark', next)
      try {
        localStorage.setItem('waywatch-theme', next ? 'dark' : 'light')
      } catch {}
      return next
    })
  }

  useEffect(() => {
    let timer
    let stopped = false
    async function poll() {
      let delay = 2000
      try {
        const res = await fetch('/api', { signal: AbortSignal.timeout(8000) })
        if (!res.ok) throw new Error(res.statusText)
        const json = await res.json()
        if (!stopped) {
          setData(json)
          setError(false)
        }
        delay = json.interval * 1000
      } catch {
        if (!stopped) setError(true)
      }
      if (!stopped) timer = setTimeout(poll, delay)
    }
    poll()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [])

  const onHover = (t, chart) => setHover(prev => (prev.t === t && prev.chart === chart ? prev : { t, chart }))

  if (!data) {
    return (
      <div className="center-state">
        <h2>Waywatch</h2>
        <p>{error ? t('connFail') : t('connecting')}</p>
      </div>
    )
  }

  const { cgroup, samples, interval, history } = data
  const latest = samples.at(-1) || {}
  const end = latest.t || Date.now()
  const span = Math.min(history, range < interval ? history : range)
  const start = end - span * 1000

  const rangeOptions = [60, 300, 900, 3600, 21600, 86400, history]
    .filter(v => v === history || (v < history && v >= interval))
    .filter((v, i, a) => a.indexOf(v) === i)
    .sort((a, b) => a - b)

  const rows = []
  samples.forEach((r, i) => {
    if (r.t < start) return
    const p = samples[i - 1]
    const dt = p ? r.t - p.t : 0
    const diff = k =>
      p &&
      r.id === p.id &&
      dt > 0 &&
      dt < interval * 1800 &&
      r[k] != null &&
      p[k] != null &&
      r[k] >= p[k]
        ? (r[k] - p[k]) / dt
        : null
    const cpu = diff('cpu')
    const user = diff('user')
    const sys = diff('system')
    const read = diff('read')
    const write = diff('write')
    rows.push({
      ...r,
      pct: cpu == null ? null : cpu / 10,
      userPct: user == null ? null : user / 10,
      sysPct: sys == null ? null : sys / 10,
      rx: read == null ? null : read * 1000,
      tx: write == null ? null : write * 1000,
    })
  })

  const curRow = rows.at(-1) || latest
  const statusInfo = error
    ? { label: t('connLost'), cls: 'status-error' }
    : STATE_META[latest.state] ? { label: t(STATE_META[latest.state].labelKey), cls: STATE_META[latest.state].cls } : { label: t('waiting'), cls: 'status-offline' }

  const common = {
    rows,
    start,
    end,
    span,
    interval,
    hoverTime: hover.t,
    activeChart: hover.chart,
    onHover,
  }

  const panels = [
    {
      id: 'cpu',
      group: 'cpu',
      el: (
        <ChartCard
          {...common}
          key="cpu"
          id="cpu"
          title={t('cpuTitle')}
          description={t('cpuDesc')}
          kind="percent"
          format={v => percent(v, 2)}
          axisFormat={v => `${+v.toFixed(1)}%`}
          series={[
            { key: 'pct', label: t('total'), color: 'var(--c-orange)' },
            { key: 'userPct', label: t('userMode'), color: 'var(--c-green)' },
            { key: 'sysPct', label: t('kernelMode'), color: 'var(--c-ochre)' },
          ]}
          footer={
            <>
              <span className="foot-item">{t('cumulative')} <strong className="mono">{seconds(latest.cpu)}</strong></span>
              <span className="foot-item">{t('user')} <strong className="mono">{seconds(latest.user)}</strong></span>
              <span className="foot-item">{t('system')} <strong className="mono">{seconds(latest.system)}</strong></span>
            </>
          }
        />
      ),
    },
    {
      id: 'mem',
      group: 'memory',
      el: (
        <ChartCard
          {...common}
          key="mem"
          id="mem"
          title={t('memTitle')}
          description={t('memDesc')}
          kind="bytes"
          format={v => bytes(v, 2)}
          axisFormat={v => bytes(v, 1)}
          series={[
            { key: 'mem', label: t('curMem'), color: 'var(--c-green)' },
            { key: 'peak', label: t('containerPeak'), color: 'var(--c-slate)', dashed: true },
          ]}
          footer={
            <>
              <span className="foot-item">{t('current')} <strong className="mono">{bytes(latest.mem)}</strong></span>
              <span className="foot-item">{t('containerPeak')} <strong className="mono">{bytes(latest.peak)}</strong></span>
              <span className="foot-item">Swap <strong className="mono">{bytes(latest.swap)}</strong></span>
            </>
          }
        />
      ),
    },
    {
      id: 'mem-detail',
      group: 'memory',
      el: (
        <ChartCard
          {...common}
          key="mem-detail"
          id="mem-detail"
          title={t('memCompTitle')}
          description={t('memCompDesc')}
          kind="bytes"
          format={v => bytes(v, 2)}
          axisFormat={v => bytes(v, 1)}
          series={[
            { key: 'anon', label: t('anon'), color: 'var(--c-green)' },
            { key: 'file', label: t('fileCache'), color: 'var(--c-olive)' },
            { key: 'kernel', label: t('kernelMem'), color: 'var(--c-orange)' },
          ]}
          footer={
            <>
              <span className="foot-item">{t('anonShort')} <strong className="mono">{bytes(latest.anon)}</strong></span>
              <span className="foot-item">{t('fileShort')} <strong className="mono">{bytes(latest.file)}</strong></span>
              <span className="foot-item">{t('kernelShort')} <strong className="mono">{bytes(latest.kernel)}</strong></span>
            </>
          }
        />
      ),
    },
    {
      id: 'swap',
      group: 'memory',
      el: (
        <ChartCard
          {...common}
          key="swap"
          id="swap"
          title={t('swapTitle')}
          description={t('swapDesc')}
          kind="bytes"
          format={v => bytes(v, 2)}
          axisFormat={v => bytes(v, 1)}
          series={[{ key: 'swap', label: 'Swap', color: 'var(--c-terracotta)' }]}
          footer={
            <>
              <span className="foot-item">{t('curSwap')} <strong className="mono">{bytes(latest.swap)}</strong></span>
              <span className="foot-item">{t('memShare')} <strong className="mono">{latest.mem && latest.swap != null ? percent((latest.swap / (latest.mem + latest.swap || 1)) * 100, 1) : '—'}</strong></span>
            </>
          }
        />
      ),
    },
    {
      id: 'io',
      group: 'io',
      el: (
        <ChartCard
          {...common}
          key="io"
          id="io"
          title={t('ioTitle')}
          description={t('ioDesc')}
          kind="bytes"
          format={v => rate(v, 2)}
          axisFormat={v => rate(v, 0)}
          series={[
            { key: 'rx', label: t('read'), color: 'var(--c-jade)' },
            { key: 'tx', label: t('write'), color: 'var(--c-orange)' },
          ]}
          footer={
            <>
              <span className="foot-item">{t('totalRead')} <strong className="mono">{bytes(latest.read)}</strong></span>
              <span className="foot-item">{t('totalWrite')} <strong className="mono">{bytes(latest.write)}</strong></span>
            </>
          }
        />
      ),
    },
    {
      id: 'tasks',
      group: 'tasks',
      el: (
        <ChartCard
          {...common}
          key="tasks"
          id="tasks"
          title={t('tasksTitle')}
          description={t('tasksDesc')}
          kind="count"
          format={count}
          axisFormat={count}
          series={[{ key: 'tasks', label: t('taskCount'), color: 'var(--c-ochre)' }]}
          footer={
            <>
              <span className="foot-item">{t('current')} <strong className="mono">{count(latest.tasks)}</strong></span>
              <span className="foot-item">{t('windowSamples')} <strong className="mono">{rows.length}</strong></span>
            </>
          }
        />
      ),
    },
  ]

  const visiblePanels = tab === 'all' ? panels : panels.filter(p => p.group === tab)

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <linearGradient id="ww-g" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34d981" />
                    <stop offset="100%" stopColor="#1fb56f" />
                  </linearGradient>
                  <linearGradient id="ww-o" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffb400" />
                    <stop offset="100%" stopColor="#e86a17" />
                  </linearGradient>
                  <clipPath id="ww-c">
                    <circle cx="32" cy="35" r="26" />
                  </clipPath>
                </defs>
                <line x1="21" y1="14" x2="14" y2="4.5" stroke="#29c777" strokeWidth="4.2" strokeLinecap="round" />
                <line x1="43" y1="14" x2="50" y2="4.5" stroke="#29c777" strokeWidth="4.2" strokeLinecap="round" />
                <g clipPath="url(#ww-c)">
                  <rect x="4" y="7" width="56" height="56" fill="url(#ww-o)" />
                  <path d="M4 7H60V34Q32 39 4 34Z" fill="url(#ww-g)" />
                  <polyline points="14,24 22,24 26,17 31,29 36,20 40,24 50,24" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.95" />
                  <path d="M11 33L18.5 54L24.5 54L32 42L39.5 54L45.5 54L53 33L46 34.2L41.5 46.5L34.5 36.2L29.5 36.2L22.5 46.5L18 34.2Z" fill="#ffffff" />
                </g>
              </svg>
            </span>
            <span className="brand-name">Waywatch</span>
          </div>

          <div className="topbar-right">
            <div className="meta-text mono">
              <span>{t('sampleEvery', { v: durationShort(interval) })}</span>
              <span>·</span>
              <span>{t('updated', { v: clock(end) })}</span>
            </div>
            <span className={`status-pill ${statusInfo.cls}`}>
              <span className="status-dot" />
              {statusInfo.label}
            </span>
            <div className="lang-wrap" ref={langRef}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setLangMenu(open => !open)}
                title="Language / 语言"
                aria-label="Language / 语言"
                aria-haspopup="menu"
                aria-expanded={langMenu}
              >
                <LanguagesIcon />
              </button>
              {langMenu && (
                <div className="lang-menu" role="menu">
                  {[['en', 'English'], ['zh', '中文']].map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={lang === code}
                      className={`lang-item${lang === code ? ' active' : ''}`}
                      onClick={() => selectLang(code)}
                    >
                      <span>{label}</span>
                      {lang === code && <span className="lang-check">✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              title={dark ? t('toLight') : t('toDark')}
              aria-label={dark ? t('toLight') : t('toDark')}
            >
              {dark ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
        </div>
      </header>

      <main className="container">
        {error ? (
          <div className="banner banner-err">{t('bannerErr')}</div>
        ) : latest.state === 'offline' ? (
          <div className="banner banner-info">{t('bannerOffline')}</div>
        ) : latest.state === 'unknown' ? (
          <div className="banner banner-warn">{t('bannerUnknown')}</div>
        ) : null}

        <section className="kpi-grid" aria-label={t('overview')}>
          <div className="kpi-card" style={{ '--kpi-accent': 'var(--c-orange)' }}>
            <div className="kpi-head">
              <span className="kpi-label">{t('cpuTitle')}</span>
              <span className="kpi-badge mono">{t('perCore')}</span>
            </div>
            <div className="kpi-value mono">{percent(curRow.pct, 2)}</div>
            <div className="kpi-sub">
              <span>{t('user')} <strong className="mono">{seconds(latest.user)}</strong></span>
              <span>{t('system')} <strong className="mono">{seconds(latest.system)}</strong></span>
            </div>
          </div>

          <div className="kpi-card" style={{ '--kpi-accent': 'var(--c-green)' }}>
            <div className="kpi-head">
              <span className="kpi-label">{t('memUsage')}</span>
              <span className="kpi-badge mono">cgroup v2</span>
            </div>
            <div className="kpi-value mono">{bytes(latest.mem)}</div>
            <div className="kpi-sub">
              <span>{t('peak')} <strong className="mono">{bytes(latest.peak)}</strong></span>
              <span>Swap <strong className="mono">{bytes(latest.swap)}</strong></span>
            </div>
          </div>

          <div className="kpi-card" style={{ '--kpi-accent': 'var(--c-jade)' }}>
            <div className="kpi-head">
              <span className="kpi-label">{t('ioTitle')}</span>
              <span className="kpi-badge mono">{t('readWrite')}</span>
            </div>
            <div className="kpi-value mono">
              {rate(curRow.rx, 1)} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>/</span> {rate(curRow.tx, 1)}
            </div>
            <div className="kpi-sub">
              <span>{t('totalReadShort')} <strong className="mono">{bytes(latest.read, 1)}</strong></span>
              <span>{t('totalWriteShort')} <strong className="mono">{bytes(latest.write, 1)}</strong></span>
            </div>
          </div>

          <div className="kpi-card" style={{ '--kpi-accent': 'var(--c-ochre)' }}>
            <div className="kpi-head">
              <span className="kpi-label">{t('activeTasks')}</span>
              <span className="kpi-badge mono">{t('withThreads')}</span>
            </div>
            <div className="kpi-value mono">{count(latest.tasks)}</div>
            <div className="kpi-sub">
              <span>{t('retain')} <strong className="mono">{durationLabel(history)}</strong></span>
              <span>{t('windowPoints', { v: rows.length })}</span>
            </div>
          </div>
        </section>

        <div className="toolbar">
          <div className="segmented" role="tablist" aria-label={t('viewLabel')}>
            {TABS.map(tabItem => (
              <button
                key={tabItem.id}
                type="button"
                role="tab"
                aria-selected={tab === tabItem.id}
                className={`seg-btn${tab === tabItem.id ? ' active' : ''}`}
                onClick={() => setTab(tabItem.id)}
              >
                {tabItem.labelKey ? t(tabItem.labelKey) : tabItem.label}
              </button>
            ))}
          </div>

          <div className="toolbar-right">
            <div className="segmented range-bar" role="group" aria-label={t('rangeLabel')}>
              {rangeOptions.map(v => (
                <button
                  key={v}
                  type="button"
                  className={`seg-btn mono${span === v ? ' active' : ''}`}
                  onClick={() => setRange(v)}
                  title={t('lastRange', { v: durationLabel(v) })}
                >
                  {durationShort(v)}
                </button>
              ))}
            </div>

            {visiblePanels.length > 1 && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCols(c => (c === 2 ? 1 : 2))}
                title={cols === 2 ? t('toSingle') : t('toGrid')}
                aria-label={cols === 2 ? t('toSingle') : t('toGrid')}
              >
                {cols === 2 ? <StackIcon /> : <GridIcon />}
              </button>
            )}
          </div>
        </div>

        <div className={`charts-grid${cols === 1 ? ' single' : ''}${visiblePanels.length === 1 ? ' one-item' : ''}`}>
          {visiblePanels.map(p => p.el)}
        </div>

        <footer className="footer">
          <span className="mono">{cgroup || '/sys/fs/cgroup/lxc.payload.waydroid'} · {t('footerMeta', { a: durationLabel(interval), b: durationLabel(history) })}</span>
          <span>{t('footerNote')}</span>
        </footer>
      </main>
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
