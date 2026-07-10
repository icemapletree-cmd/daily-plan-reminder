import { useEffect, useMemo, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ListTodo,
  Music2,
  Palette,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
  Upload,
  UserRound,
  Volume2,
} from 'lucide-react'
import './App.css'

type RepeatType = 'none' | 'daily' | 'weekdays'
type PlanStatus = 'pending' | 'done' | 'skipped' | 'delayed'
type ReminderSound = string
type ThemeId = 'light' | 'dark' | 'kids' | 'study' | 'work'

type UserProfile = {
  id: string
  name: string
}

type Plan = {
  id: string
  userId?: string
  title: string
  taskId?: string
  startTime: string
  durationMinutes: number
  repeatType: RepeatType
  enabled: boolean
  status?: PlanStatus
  reminderEnabled?: boolean
  reminderSound?: ReminderSound
  delayedUntil?: string
}

type ParsedPlan = {
  title: string
  startTime: string
  durationMinutes: number
}

type BuiltinSound = {
  id: string
  label: string
  url: string
}

type CustomSound = {
  id: string
  label: string
}

type RuntimeStatus = 'active' | 'upcoming' | 'ended' | 'done' | 'skipped' | 'delayed' | 'off'

const storageVersion = 1
const dayMinutes = 24 * 60
const reminderChannelId = 'daily-plan-reminders'
const defaultUserId = 'me'
const defaultUsers: UserProfile[] = [{ id: defaultUserId, name: '默认用户' }]
const planColors = ['#2563eb', '#7c3aed', '#0891b2', '#f97316', '#16a34a', '#db2777', '#0f766e']
const customSoundDbName = 'daily-plan-custom-sounds'
const customSoundStoreName = 'tracks'
const builtinSounds: BuiltinSound[] = [
  { id: 'music-default', label: '默认音乐铃声', url: '/music/default-music.mp3' },
  { id: 'music-crisp', label: '清脆提醒音', url: '/music/crisp-message.mp3' },
  { id: 'music-ipad', label: 'iPad 消息音', url: '/music/ipad-message.mp3' },
  { id: 'music-bird', label: '早春鸟鸣音', url: '/music/spring-bird.mp3' },
  { id: 'music-cartoon', label: '卡通提示音', url: '/music/cartoon-message.mp3' },
]
const defaultReminderSoundId = builtinSounds[0].id
const legacySoundMap: Record<string, string> = {
  system: defaultReminderSoundId,
  music: defaultReminderSoundId,
  bright: 'music-crisp',
  soft: 'music-bird',
}

const themes: Record<
  ThemeId,
  {
    id: ThemeId
    name: string
    tone: string
    bg: string
    surface: string
    text: string
    muted: string
    primary: string
    accent: string
    ringTrack: string
  }
> = {
  light: {
    id: 'light',
    name: '清爽',
    tone: '日常计划',
    bg: '#f6f9ff',
    surface: '#ffffff',
    text: '#101828',
    muted: '#667085',
    primary: '#2563eb',
    accent: '#06b6d4',
    ringTrack: '#dbeafe',
  },
  dark: {
    id: 'dark',
    name: '深色',
    tone: '夜间低光',
    bg: '#0f172a',
    surface: '#1e293b',
    text: '#e2e8f0',
    muted: '#94a3b8',
    primary: '#38bdf8',
    accent: '#a78bfa',
    ringTrack: '#334155',
  },
  kids: {
    id: 'kids',
    name: '儿童',
    tone: '明快活泼',
    bg: '#f7fbff',
    surface: '#ffffff',
    text: '#1f2937',
    muted: '#667085',
    primary: '#f97316',
    accent: '#22c55e',
    ringTrack: '#fed7aa',
  },
  study: {
    id: 'study',
    name: '学习',
    tone: '安静专注',
    bg: '#f4fbf7',
    surface: '#ffffff',
    text: '#112018',
    muted: '#587064',
    primary: '#16a34a',
    accent: '#0891b2',
    ringTrack: '#dcfce7',
  },
  work: {
    id: 'work',
    name: '工作',
    tone: '清晰高效',
    bg: '#f7f8fb',
    surface: '#ffffff',
    text: '#111827',
    muted: '#6b7280',
    primary: '#4f46e5',
    accent: '#0ea5e9',
    ringTrack: '#e0e7ff',
  },
}

const templatePlaceholder = `7:10-7:40 早餐
7:40-8:10 学习
8:10-10:00 出去玩
10:00-10:20 喝水、换衣服、休息
21:00 入睡`

const defaultPlans: Plan[] = [
  {
    id: 'plan-breakfast',
    userId: defaultUserId,
    title: '早餐',
    startTime: '07:10',
    durationMinutes: 30,
    repeatType: 'daily',
    enabled: true,
    reminderEnabled: true,
    reminderSound: defaultReminderSoundId,
  },
  {
    id: 'plan-study',
    userId: defaultUserId,
    title: '学习',
    startTime: '07:40',
    durationMinutes: 30,
    repeatType: 'daily',
    enabled: true,
    reminderEnabled: true,
    reminderSound: 'music-crisp',
  },
  {
    id: 'plan-sleep',
    userId: defaultUserId,
    title: '入睡',
    startTime: '21:00',
    durationMinutes: 30,
    repeatType: 'daily',
    enabled: true,
    reminderEnabled: true,
    reminderSound: 'music-bird',
  },
]

const repeatLabel: Record<RepeatType, string> = {
  none: '仅今天',
  daily: '每天',
  weekdays: '工作日',
}

const statusLabel: Record<RuntimeStatus, string> = {
  active: '进行中',
  upcoming: '未开始',
  ended: '已结束',
  done: '已完成',
  skipped: '已跳过',
  delayed: '已延后',
  off: '已关闭',
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as { version?: number; value?: T }
    return parsed.version === storageVersion && parsed.value ? parsed.value : fallback
  } catch {
    return fallback
  }
}

function usePersistentState<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => readStorage(key, fallback))

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify({ version: storageVersion, value }))
  }, [key, value])

  return [value, setValue] as const
}

function clampNumber(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

function minutesFromTime(time: string) {
  const [hour = '0', minute = '0'] = time.split(':')
  return clampNumber(Number(hour), 0, 23) * 60 + clampNumber(Number(minute), 0, 59)
}

function formatClockMinute(minuteOfDay: number) {
  const safeMinute = ((minuteOfDay % dayMinutes) + dayMinutes) % dayMinutes
  const hour = Math.floor(safeMinute / 60)
  const minute = safeMinute % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function formatCountdown(totalSeconds: number) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const seconds = safeSeconds % 60
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function todayKey(timestamp = Date.now()) {
  return new Date(timestamp).toISOString().slice(0, 10)
}

function getPlanUserId(plan: Pick<Plan, 'userId'>) {
  return plan.userId ?? defaultUserId
}

function isSleepTitle(title: string) {
  return /睡眠|入睡|睡觉|午睡|晚睡|就寝|安睡/.test(title)
}

function colorForTitle(title: string) {
  if (isSleepTitle(title)) return '#2563eb'
  const hash = Array.from(title).reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return planColors[hash % planColors.length]
}

function parseTemplatePlans(input: string): ParsedPlan[] {
  const parsedLines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^(\d{1,2}):(\d{2})(?:\s*[-–—]\s*(\d{1,2}):(\d{2}))?\s+(.+)$/)
      if (!match) return null
      const startHour = Number(match[1])
      const startMinuteValue = Number(match[2])
      const endHour = match[3] ? Number(match[3]) : null
      const endMinuteValue = match[4] ? Number(match[4]) : null
      if (
        startHour > 23 ||
        startMinuteValue > 59 ||
        (endHour !== null && endHour > 23) ||
        (endMinuteValue !== null && endMinuteValue > 59)
      ) {
        return null
      }
      return {
        startMinute: startHour * 60 + startMinuteValue,
        endMinute: endHour === null || endMinuteValue === null ? null : endHour * 60 + endMinuteValue,
        title: match[5].trim().slice(0, 22),
      }
    })
    .filter((line): line is { startMinute: number; endMinute: number | null; title: string } => Boolean(line?.title))

  return parsedLines.map((line, index) => {
    const nextLine = parsedLines[index + 1]
    let endMinute = line.endMinute
    if (endMinute === null) {
      endMinute = nextLine && nextLine.startMinute > line.startMinute ? nextLine.startMinute : line.startMinute + 30
    }
    if (endMinute <= line.startMinute) endMinute += dayMinutes
    return {
      title: line.title,
      startTime: formatClockMinute(line.startMinute),
      durationMinutes: clampNumber(endMinute - line.startMinute, 1, 240),
    }
  })
}

function notificationIdForPlan(planId: string) {
  const hash = Array.from(planId).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 100000, 7)
  return 31000 + hash
}

function nextOccurrenceDate(startTime: string) {
  const now = new Date()
  const [hour = '0', minute = '0'] = startTime.split(':')
  const target = new Date()
  target.setHours(Number(hour), Number(minute), 0, 0)
  if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1)
  return target
}

function getRuntimeStatus(plan: Plan, currentMinute: number): RuntimeStatus {
  if (!plan.enabled) return 'off'
  if (plan.status === 'done') return 'done'
  if (plan.status === 'skipped') return 'skipped'
  if (plan.status === 'delayed') return 'delayed'
  const start = minutesFromTime(plan.startTime)
  const end = start + clampNumber(plan.durationMinutes, 1, 240)
  if (currentMinute >= start && currentMinute < end) return 'active'
  if (currentMinute < start) return 'upcoming'
  return 'ended'
}

function normalizeSoundId(sound?: ReminderSound) {
  if (!sound) return defaultReminderSoundId
  return legacySoundMap[sound] ?? sound
}

function getSoundLabel(sound: ReminderSound | undefined, customSounds: CustomSound[]) {
  const soundId = normalizeSoundId(sound)
  return builtinSounds.find((item) => item.id === soundId)?.label ?? customSounds.find((item) => item.id === soundId)?.label ?? '自定义音乐'
}

function openCustomSoundDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(customSoundDbName, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(customSoundStoreName)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function putCustomSoundBlob(id: string, file: File) {
  const db = await openCustomSoundDb()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(customSoundStoreName, 'readwrite')
    transaction.objectStore(customSoundStoreName).put(file, id)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  db.close()
}

async function getCustomSoundBlob(id: string) {
  const db = await openCustomSoundDb()
  const blob = await new Promise<Blob | null>((resolve, reject) => {
    const transaction = db.transaction(customSoundStoreName, 'readonly')
    const request = transaction.objectStore(customSoundStoreName).get(id)
    request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null)
    request.onerror = () => reject(request.error)
  })
  db.close()
  return blob
}

async function requestNotificationPermission() {
  if (Capacitor.isNativePlatform()) {
    const current = await LocalNotifications.checkPermissions()
    if (current.display === 'granted') return true
    const result = await LocalNotifications.requestPermissions()
    return result.display === 'granted'
  }
  if (!('Notification' in window)) return true
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  const permission = await Notification.requestPermission()
  return permission === 'granted'
}

function playFallbackTone() {
  const audioWindow = window as Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext }
  const AudioContextClass = audioWindow.AudioContext || audioWindow.webkitAudioContext
  if (!AudioContextClass) return false
  const context = new AudioContextClass()
  const gain = context.createGain()
  const oscillator = context.createOscillator()
  oscillator.type = 'sine'
  oscillator.frequency.value = 880
  gain.gain.setValueAtTime(0.0001, context.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.28, context.currentTime + 0.04)
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 1.2)
  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start()
  oscillator.stop(context.currentTime + 1.25)
  return true
}

function App() {
  const [now, setNow] = useState(Date.now())
  const [plans, setPlans] = usePersistentState<Plan[]>('plans', defaultPlans)
  const [users, setUsers] = usePersistentState<UserProfile[]>('users', defaultUsers)
  const [activeUserId, setActiveUserId] = usePersistentState<string>('active-user-id', defaultUserId)
  const [remindersArmed, setRemindersArmed] = usePersistentState<boolean>('daily-reminders-armed', false)
  const [themeId, setThemeId] = usePersistentState<ThemeId>('daily-theme', 'light')
  const [customSounds, setCustomSounds] = usePersistentState<CustomSound[]>('custom-sounds', [])
  const [templateOpen, setTemplateOpen] = useState(false)
  const [templateDraft, setTemplateDraft] = useState({
    userId: activeUserId,
    newUserName: '',
    text: '',
  })
  const [templateMessage, setTemplateMessage] = useState('')
  const [toast, setToast] = useState('今日计划提醒已准备')
  const [ringingPlan, setRingingPlan] = useState<Plan | null>(null)
  const [planDraft, setPlanDraft] = useState({
    title: '',
    startTime: '19:30',
    durationMinutes: 30,
    repeatType: 'daily' as RepeatType,
    reminderSound: defaultReminderSoundId,
  })
  const triggeredRef = useRef<Set<string>>(new Set())
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)

  const currentDate = new Date(now)
  const currentMinute = currentDate.getHours() * 60 + currentDate.getMinutes()
  const currentSecond = currentDate.getSeconds()
  const visiblePlans = useMemo(() => {
    return plans
      .filter((plan) => getPlanUserId(plan) === activeUserId)
      .sort((first, second) => first.startTime.localeCompare(second.startTime))
  }, [activeUserId, plans])
  const activeUser = users.find((user) => user.id === activeUserId) ?? users[0] ?? defaultUsers[0]
  const activePlan = visiblePlans.find((plan) => getRuntimeStatus(plan, currentMinute) === 'active') ?? null
  const nextPlan =
    visiblePlans.find((plan) => {
      const status = getRuntimeStatus(plan, currentMinute)
      return status === 'upcoming' || status === 'delayed'
    }) ?? null
  const completedCount = visiblePlans.filter((plan) => plan.status === 'done').length
  const enabledCount = visiblePlans.filter((plan) => plan.enabled).length
  const theme = themes[themeId]
  const activeStartMinute = activePlan ? minutesFromTime(activePlan.startTime) : 0
  const activeEndMinute = activePlan ? activeStartMinute + activePlan.durationMinutes : 0
  const activeProgress =
    activePlan && activePlan.durationMinutes > 0
      ? Math.min(1, Math.max(0, (currentMinute - activeStartMinute) / activePlan.durationMinutes))
      : 0
  const nextTargetMinute = nextPlan ? minutesFromTime(nextPlan.delayedUntil ?? nextPlan.startTime) : null
  const currentTotalSeconds = currentMinute * 60 + currentSecond
  const nextCountdownSeconds =
    nextTargetMinute === null
      ? null
      : Math.max(0, nextTargetMinute * 60 - currentTotalSeconds)

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    document.documentElement.style.setProperty('--app-bg', theme.bg)
    document.documentElement.style.setProperty('--app-surface', theme.surface)
    document.documentElement.style.setProperty('--app-text', theme.text)
    document.documentElement.style.setProperty('--app-muted', theme.muted)
    document.documentElement.style.setProperty('--app-primary', theme.primary)
    document.documentElement.style.setProperty('--app-accent', theme.accent)
    document.documentElement.style.setProperty('--app-ring-track', theme.ringTrack)
  }, [theme])

  function stopReminderAudio() {
    audioRef.current?.pause()
    audioRef.current = null
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }
  }

  async function playReminderSound(sound?: ReminderSound) {
    stopReminderAudio()
    const soundId = normalizeSoundId(sound)
    const builtinSound = builtinSounds.find((item) => item.id === soundId)
    let soundUrl = builtinSound?.url ?? null
    if (!soundUrl) {
      const customBlob = await getCustomSoundBlob(soundId)
      if (customBlob) {
        soundUrl = URL.createObjectURL(customBlob)
        audioUrlRef.current = soundUrl
      }
    }
    if (!soundUrl) {
      return playFallbackTone()
    }
    const audio = new Audio(soundUrl)
    audio.preload = 'auto'
    audio.volume = 0.9
    audio.onended = () => {
      if (audioRef.current === audio) stopReminderAudio()
    }
    audioRef.current = audio
    try {
      await audio.play()
      return true
    } catch {
      return playFallbackTone()
    }
  }

  useEffect(() => {
    return () => stopReminderAudio()
  }, [])

  useEffect(() => {
    if (!remindersArmed) return
    const today = todayKey(now)
    visiblePlans.forEach((plan) => {
      if (!plan.enabled || plan.reminderEnabled === false) return
      const start = minutesFromTime(plan.startTime)
      const key = `${today}-${plan.id}-${plan.startTime}`
      if (start === currentMinute && !triggeredRef.current.has(key)) {
        triggeredRef.current.add(key)
        void fireReminder(plan)
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMinute, remindersArmed, visiblePlans])

  async function fireReminder(plan: Plan) {
    const sound = plan.reminderSound ?? defaultReminderSoundId
    await playReminderSound(sound)
    setRingingPlan(plan)
    setToast(`提醒：${plan.startTime} ${plan.title}`)
    if (!Capacitor.isNativePlatform() && 'Notification' in window && Notification.permission === 'granted') {
      new Notification('计划提醒', { body: `${plan.startTime} ${plan.title}` })
    }
  }

  async function armTodayReminders() {
    const granted = await requestNotificationPermission()
    if (!granted) {
      setToast('通知权限未开启，无法到点提醒')
      return
    }
    setRemindersArmed(true)
    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.createChannel({
        id: reminderChannelId,
        name: '每日计划提醒',
        description: '每日计划到点提醒',
        importance: 5,
        visibility: 1,
        vibration: true,
      })
      const notifications = visiblePlans
        .filter((plan) => plan.enabled && plan.reminderEnabled !== false)
        .map((plan) => ({
          id: notificationIdForPlan(plan.id),
          title: '计划提醒',
          body: `${plan.startTime} ${plan.title}`,
          schedule: { at: nextOccurrenceDate(plan.startTime) },
          channelId: reminderChannelId,
        }))
      if (notifications.length > 0) {
        await LocalNotifications.schedule({ notifications })
      }
    }
    setToast(`已启用 ${visiblePlans.filter((plan) => plan.enabled).length} 条计划提醒`)
  }

  function updatePlanStatus(planId: string, status: PlanStatus) {
    setPlans((current) => current.map((plan) => (plan.id === planId ? { ...plan, status } : plan)))
  }

  function resetPlanStatus(planId: string) {
    setPlans((current) =>
      current.map((plan) => {
        if (plan.id !== planId) return plan
        const { status: _status, delayedUntil: _delayedUntil, ...rest } = plan
        return rest
      }),
    )
  }

  function delayPlan(plan: Plan) {
    const delayedUntil = formatClockMinute(minutesFromTime(plan.startTime) + 10)
    setPlans((current) =>
      current.map((item) =>
        item.id === plan.id ? { ...item, status: 'delayed', delayedUntil } : item,
      ),
    )
    setToast(`${plan.title} 已延后 10 分钟`)
  }

  function switchUser(userId: string) {
    setActiveUserId(userId)
    setToast(`已切换到${users.find((user) => user.id === userId)?.name ?? '用户'}的计划`)
  }

  async function handleCustomSoundFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    const isMp3 = file.type === 'audio/mpeg' || file.name.toLowerCase().endsWith('.mp3')
    if (!isMp3) {
      setToast('请选择 mp3 格式音乐')
      return
    }
    const soundId = `custom-${Date.now()}`
    const label = file.name.replace(/\.mp3$/i, '').slice(0, 18) || '自定义音乐'
    try {
      await putCustomSoundBlob(soundId, file)
      setCustomSounds((current) => [...current, { id: soundId, label }])
      setPlanDraft((current) => ({ ...current, reminderSound: soundId }))
      setToast(`已导入自定义铃声：${label}`)
    } catch {
      setToast('自定义音乐保存失败，请换一个 mp3 文件再试')
    }
  }

  function addPlan() {
    const title = planDraft.title.trim().slice(0, 22)
    if (!title) {
      setToast('计划名称不能为空')
      return
    }
    const plan: Plan = {
      id: `plan-${Date.now()}`,
      userId: activeUserId,
      title,
      startTime: planDraft.startTime,
      durationMinutes: clampNumber(planDraft.durationMinutes, 1, 240),
      repeatType: planDraft.repeatType,
      enabled: true,
      reminderEnabled: true,
      reminderSound: planDraft.reminderSound,
    }
    setPlans((current) => [...current, plan].sort((first, second) => first.startTime.localeCompare(second.startTime)))
    setPlanDraft({ ...planDraft, title: '' })
    setToast(`已添加计划：${plan.title}`)
  }

  function openTemplateImport() {
    setTemplateDraft((current) => ({
      ...current,
      userId: activeUserId,
      newUserName: '',
    }))
    setTemplateMessage('')
    setTemplateOpen(true)
  }

  function importTemplatePlans() {
    const parsedPlans = parseTemplatePlans(templateDraft.text)
    if (parsedPlans.length === 0) {
      setTemplateMessage('没有识别到计划，请按“7:10-7:40 早餐”的格式每行填写一条。')
      return
    }

    const newUserName = templateDraft.newUserName.trim().slice(0, 12)
    const matchedUser = newUserName ? users.find((user) => user.name === newUserName) : null
    const targetUserId = newUserName ? matchedUser?.id ?? `user-${Date.now()}` : templateDraft.userId
    const targetUserName = newUserName || users.find((user) => user.id === targetUserId)?.name || defaultUsers[0].name

    if (newUserName && !matchedUser) {
      setUsers((current) => [...current, { id: targetUserId, name: newUserName }])
    }

    const stamp = Date.now()
    const generatedPlans: Plan[] = parsedPlans.map((plan, index) => ({
      id: `plan-${targetUserId}-${stamp}-${index}`,
      userId: targetUserId,
      title: plan.title,
      startTime: plan.startTime,
      durationMinutes: plan.durationMinutes,
      repeatType: 'daily',
      enabled: true,
      reminderEnabled: true,
      reminderSound: isSleepTitle(plan.title) ? 'music-bird' : defaultReminderSoundId,
    }))

    setPlans((current) =>
      [...current.filter((plan) => getPlanUserId(plan) !== targetUserId), ...generatedPlans].sort((first, second) =>
        first.startTime.localeCompare(second.startTime),
      ),
    )
    setActiveUserId(targetUserId)
    setTemplateDraft({ userId: targetUserId, newUserName: '', text: templateDraft.text })
    setTemplateOpen(false)
    setToast(`已为${targetUserName}生成 ${generatedPlans.length} 条计划`)
  }

  return (
    <main className={`app-shell daily-shell theme-${themeId}`}>
      <section className="app-topbar">
        <div>
          <p className="eyebrow">Daily Plan</p>
          <h1>每日计划提醒</h1>
        </div>
        <button className="icon-button" type="button" aria-label="启用提醒" onClick={armTodayReminders}>
          <Bell size={20} />
        </button>
      </section>

      <section className="screen daily-screen" aria-label="每日计划">
        <div className="focus-hero" style={{ '--plan-color': colorForTitle(activePlan?.title ?? '自由时间') } as React.CSSProperties}>
          <div className="focus-hero-main">
            <span>{activePlan ? '当前正在进行' : '当前空闲'}</span>
            <strong>{activePlan?.title ?? '自由时间'}</strong>
            <small>
              {activePlan
                ? `${activePlan.startTime} - ${formatClockMinute(activeEndMinute)} · 已进行 ${Math.max(0, currentMinute - activeStartMinute)} 分钟`
                : '没有正在进行的计划，可以提前准备下一项'}
            </small>
          </div>
          <div className="focus-progress" aria-label="当前任务进度">
            <span style={{ width: `${Math.round(activeProgress * 100)}%` }} />
          </div>
          <div className="next-countdown">
            <span>下一提醒</span>
            <strong>{nextCountdownSeconds === null ? '--:--' : formatCountdown(nextCountdownSeconds)}</strong>
            <small>{nextPlan ? `${nextPlan.startTime} · ${nextPlan.title}` : '今日无后续计划'}</small>
          </div>
        </div>

        <div className="skin-strip" aria-label="切换软件皮肤">
          <span>
            <Palette size={15} />
            皮肤
          </span>
          <div>
            {Object.values(themes).map((item) => (
              <button
                key={item.id}
                className={themeId === item.id ? 'skin-chip active' : 'skin-chip'}
                type="button"
                onClick={() => setThemeId(item.id)}
                style={
                  {
                    '--theme-primary': item.primary,
                    '--theme-accent': item.accent,
                  } as React.CSSProperties
                }
              >
                <i />
                {item.name}
              </button>
            ))}
          </div>
        </div>

        <div className="daily-toolbar">
          <UserSwitcher users={users} activeUserId={activeUserId} onChange={switchUser} />
          <button className="toolbar-button" type="button" onClick={openTemplateImport}>
            <ListTodo size={17} />
            模板导入
          </button>
        </div>

        <div className="reminder-panel">
          <div>
            <span className={remindersArmed ? 'status-dot active' : 'status-dot'} />
            <strong>{remindersArmed ? '今日提醒已启用' : '今日提醒未启用'}</strong>
            <small>电脑预览会在页面打开时播放提示音；APK 会使用系统通知提醒。</small>
          </div>
          <button className="secondary-button compact" type="button" onClick={armTodayReminders}>
            <Bell size={17} />
            启用今日提醒
          </button>
        </div>

        <div className="section-title compact">
          <div>
            <p className="eyebrow">Schedule</p>
            <h2>{activeUser.name}的今日计划</h2>
          </div>
          <CalendarDays size={22} />
        </div>

        <div className="daily-plan-list">
          {visiblePlans.map((plan) => {
            const status = getRuntimeStatus(plan, currentMinute)
            const endTime = plan.delayedUntil ?? formatClockMinute(minutesFromTime(plan.startTime) + plan.durationMinutes)
            return (
              <article
                key={plan.id}
                className={`daily-plan-item status-${status}`}
                style={{ '--plan-color': colorForTitle(plan.title) } as React.CSSProperties}
              >
                <div className="plan-time">
                  <strong>{plan.startTime}</strong>
                  <span>{endTime}</span>
                </div>
                <div className="plan-main">
                  <div className="plan-title-row">
                    <strong>{plan.title}</strong>
                  <span className={`plan-status status-${status}`}>{statusLabel[status]}</span>
                </div>
                <span>
                    {plan.durationMinutes} 分钟 · {repeatLabel[plan.repeatType]} · {getSoundLabel(plan.reminderSound, customSounds)}
                </span>
              </div>
                <div className="plan-actions">
                  <button className="action-pill" type="button" onClick={() => updatePlanStatus(plan.id, 'done')}>
                    <CheckCircle2 size={18} />
                    <span>完成</span>
                  </button>
                  <button className="action-pill" type="button" onClick={() => delayPlan(plan)}>
                    <SkipForward size={18} />
                    <span>延后</span>
                  </button>
                  <button className="action-pill" type="button" onClick={() => resetPlanStatus(plan.id)}>
                    <RotateCcw size={18} />
                    <span>重置</span>
                  </button>
                  <button
                    className="action-pill danger"
                    type="button"
                    onClick={() => setPlans((current) => current.filter((item) => item.id !== plan.id))}
                  >
                    <Trash2 size={18} />
                    <span>删除</span>
                  </button>
                </div>
              </article>
            )
          })}
          {visiblePlans.length === 0 && (
            <article className="empty-state">
              <Clock3 size={20} />
              <span>这个用户还没有计划，可以手动添加或用模板导入。</span>
            </article>
          )}
        </div>

        <div className="section-title compact">
          <div>
            <p className="eyebrow">New</p>
            <h2>添加计划</h2>
          </div>
          <Plus size={22} />
        </div>

        <div className="plan-form">
          <label>
            <span>事项</span>
            <input
              value={planDraft.title}
              maxLength={22}
              placeholder="例如 练琴"
              onChange={(event) => setPlanDraft({ ...planDraft, title: event.target.value })}
            />
          </label>
          <div className="form-grid">
            <label>
              <span>开始</span>
              <input
                type="time"
                value={planDraft.startTime}
                onChange={(event) => setPlanDraft({ ...planDraft, startTime: event.target.value })}
              />
            </label>
            <label>
              <span>分钟</span>
              <input
                type="number"
                min={1}
                max={240}
                value={planDraft.durationMinutes}
                onChange={(event) => setPlanDraft({ ...planDraft, durationMinutes: Number(event.target.value) })}
              />
            </label>
          </div>
          <div className="form-grid">
            <label>
              <span>提醒音</span>
              <select
                value={normalizeSoundId(planDraft.reminderSound)}
                onChange={(event) => setPlanDraft({ ...planDraft, reminderSound: event.target.value as ReminderSound })}
              >
                <optgroup label="默认音乐">
                  {builtinSounds.map((sound) => (
                    <option key={sound.id} value={sound.id}>
                      {sound.label}
                    </option>
                  ))}
                </optgroup>
                {customSounds.length > 0 && (
                  <optgroup label="自定义音乐">
                    {customSounds.map((sound) => (
                      <option key={sound.id} value={sound.id}>
                        {sound.label}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <label>
              <span>重复</span>
              <select
                value={planDraft.repeatType}
                onChange={(event) => setPlanDraft({ ...planDraft, repeatType: event.target.value as RepeatType })}
              >
                <option value="none">仅今天</option>
                <option value="daily">每天</option>
                <option value="weekdays">工作日</option>
              </select>
            </label>
          </div>
          <div className="audio-picker">
            <label className="upload-music">
              <input type="file" accept=".mp3,audio/mpeg" onChange={handleCustomSoundFile} />
              <Upload size={17} />
              导入 MP3
            </label>
            <small>默认铃声来自 music 文件夹；导入后会保存到本机，并出现在提醒音列表。</small>
          </div>
          <div className="form-actions">
            <button className="text-toggle" type="button" onClick={() => void playReminderSound(planDraft.reminderSound)}>
              <Volume2 size={16} />
              试听
            </button>
            <button className="secondary-button" type="button" onClick={addPlan}>
              <Plus size={18} />
              添加计划
            </button>
          </div>
        </div>

        <p className="toast-line">{toast}</p>
        <div className="daily-footer">
          <span>{enabledCount} 条提醒</span>
          <span>{completedCount} 条已完成</span>
        </div>
      </section>

      {templateOpen && (
        <div className="template-backdrop" role="dialog" aria-modal="true" aria-label="模板导入计划">
          <div className="template-dialog">
            <header>
              <div>
                <p className="eyebrow">Import</p>
                <h2>粘贴模板生成计划</h2>
              </div>
              <button className="text-toggle" type="button" onClick={() => setTemplateOpen(false)}>
                关闭
              </button>
            </header>
            <label>
              <span>选择已有用户</span>
              <select
                value={templateDraft.userId}
                onChange={(event) => setTemplateDraft({ ...templateDraft, userId: event.target.value })}
              >
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>新用户名称</span>
              <input
                value={templateDraft.newUserName}
                maxLength={12}
                placeholder="填写后会为新用户生成计划"
                onChange={(event) => setTemplateDraft({ ...templateDraft, newUserName: event.target.value })}
              />
            </label>
            <label>
              <span>计划模板</span>
              <textarea
                value={templateDraft.text}
                rows={12}
                placeholder={templatePlaceholder}
                onChange={(event) => setTemplateDraft({ ...templateDraft, text: event.target.value })}
              />
            </label>
            <p className="template-hint">每行一条：开始-结束 事项。最后一条可以只写开始时间，默认 30 分钟。</p>
            {templateMessage && <p className="template-result">{templateMessage}</p>}
            <div className="template-actions">
              <button className="secondary-button" type="button" onClick={() => setTemplateDraft({ ...templateDraft, text: templatePlaceholder })}>
                填入示例
              </button>
              <button className="primary-button" type="button" onClick={importTemplatePlans}>
                <Plus size={18} />
                生成计划
              </button>
            </div>
          </div>
        </div>
      )}

      {ringingPlan && (
        <div className="ring-backdrop" role="dialog" aria-modal="true" aria-label="计划提醒">
          <div className="ring-dialog">
            <Music2 size={28} />
            <span>{ringingPlan.startTime}</span>
            <strong>{ringingPlan.title}</strong>
            <div className="ring-actions">
              <button className="text-toggle" type="button" onClick={() => delayPlan(ringingPlan)}>
                延后 10 分钟
              </button>
              <button
                className="primary-button"
                type="button"
                onClick={() => {
                  updatePlanStatus(ringingPlan.id, 'done')
                  setRingingPlan(null)
                }}
              >
                知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

function UserSwitcher({
  users,
  activeUserId,
  onChange,
}: {
  users: UserProfile[]
  activeUserId: string
  onChange: (userId: string) => void
}) {
  return (
    <div className="user-switcher compact-switcher" aria-label="切换显示用户计划">
      <span>
        <UserRound size={15} />
        用户
      </span>
      <div className="user-chip-row">
        {users.map((user) => (
          <button
            key={user.id}
            className={activeUserId === user.id ? 'user-chip active' : 'user-chip'}
            type="button"
            onClick={() => onChange(user.id)}
          >
            {user.name}
          </button>
        ))}
      </div>
    </div>
  )
}

export default App
