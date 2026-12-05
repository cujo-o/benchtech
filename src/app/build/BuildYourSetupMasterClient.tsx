'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useCartStore } from '@/lib/store/useCartStore'
import {
  generateAdaptiveSetupRecommendations,
  revalidateSetupItemsAction,
  saveSetupBuildAction,
  deleteSavedSetupBuildAction,
  reportSetupRecommendationIssueAction,
  type SetupConsultationInput,
  type SetupDeviceCategory,
  type SetupRecommendationOption,
  type SavedBuildRecord,
  type CatalogProductSummary,
} from './actions'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Smartphone,
  Camera,
  Gamepad2,
  Headphones,
  Laptop,
  Layers,
  Monitor,
  Cpu,
  GraduationCap,
  Video,
  Code2,
  Briefcase,
  Compass,
  Box,
  Radio,
  Music,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  RefreshCw,
  ShoppingBag,
  Loader2,
  SlidersHorizontal,
  Bookmark,
  Copy,
  Check,
  Scale,
  Trash2,
  Zap,
  Flag,
  HardDrive,
} from 'lucide-react'

const SETUP_TYPES: Array<{
  id: SetupDeviceCategory
  label: string
  desc: string
  icon: typeof Laptop
}> = [
  {
    id: 'laptop',
    label: 'Laptop',
    desc: 'Portable laptop matched to battery life, screen size, ports, and software workload.',
    icon: Laptop,
  },
  {
    id: 'laptop_workstation',
    label: 'Laptop Workstation',
    desc: 'Laptop paired with external monitor(s), dock, peripherals, and power protection.',
    icon: Layers,
  },
  {
    id: 'desktop',
    label: 'Desktop PC Setup',
    desc: 'Desktop system paired with a compatible monitor and desk peripherals.',
    icon: Monitor,
  },
  {
    id: 'mini_pc',
    label: 'Mini PC / Compact Setup',
    desc: 'Space-saving compact computer paired with display and desk gear.',
    icon: HardDrive,
  },
  {
    id: 'phone_mobile',
    label: 'Smartphone & Mobile Tech',
    desc: 'iPhones, Samsung Galaxy, tablets, mobile photography, and daily mobile gear.',
    icon: Smartphone,
  },
  {
    id: 'camera_creator',
    label: 'Camera & Content Gear',
    desc: 'Pocket gimbals, mirrorless/DSLR cameras, microphones, and creator kits.',
    icon: Camera,
  },
  {
    id: 'gaming_console',
    label: 'Gaming Console Setup',
    desc: 'PlayStation, Xbox, handheld consoles, gaming displays, and controllers.',
    icon: Gamepad2,
  },
  {
    id: 'peripherals_accessories',
    label: 'Displays & Peripherals',
    desc: 'Monitors, headphones, keyboards, mice, external storage, routers, and UPS.',
    icon: Headphones,
  },
  {
    id: 'multi_device',
    label: 'Multi-Device Ecosystem',
    desc: 'Combine a phone, laptop, camera, monitor, or peripheral bundle in one budget.',
    icon: Cpu,
  },
]

const PURPOSE_CATEGORIES = [
  {
    id: 'gaming',
    label: 'Gaming & Esports',
    desc: 'Competitive titles, AAA games, simulation, or console gaming.',
    icon: Gamepad2,
  },
  {
    id: 'student',
    label: 'Student / Education',
    desc: 'Coursework, online classes, research, virtual labs, and battery longevity.',
    icon: GraduationCap,
  },
  {
    id: 'content_creation',
    label: 'Content Creation',
    desc: 'Video editing, photography, vlogging, graphics, and colour grading.',
    icon: Video,
  },
  {
    id: 'programming',
    label: 'Programming & Dev',
    desc: 'Web, mobile, backend, Docker/VMs, IDEs, and compiling.',
    icon: Code2,
  },
  {
    id: 'office_business',
    label: 'Office & Business',
    desc: 'Spreadsheets, accounting, CRM, meetings, and multitasking.',
    icon: Briefcase,
  },
  {
    id: 'engineering_cad',
    label: 'Engineering & CAD',
    desc: 'AutoCAD, Revit, SolidWorks, modelling, and technical workflows.',
    icon: Compass,
  },
  {
    id: '3d_animation',
    label: '3D & Animation',
    desc: 'Blender, Cinema 4D, After Effects, and rendering.',
    icon: Box,
  },
  {
    id: 'ai_ml',
    label: 'AI / Machine Learning',
    desc: 'Local model inference, Python data science, and GPU compute.',
    icon: Cpu,
  },
  {
    id: 'cybersecurity',
    label: 'Cybersecurity & Labs',
    desc: 'Virtual machines, containers, network labs, and multi-OS testing.',
    icon: ShieldAlert,
  },
  {
    id: 'streaming',
    label: 'Streaming & Broadcast',
    desc: 'Live streaming, OBS Studio, recording, and multi-camera workflows.',
    icon: Radio,
  },
  {
    id: 'music_production',
    label: 'Music Production',
    desc: 'DAWs, sample libraries, audio interfaces, and low-latency recording.',
    icon: Music,
  },
  {
    id: 'general',
    label: 'General / Custom Use',
    desc: 'Everyday browsing, media, communication, or custom needs.',
    icon: SlidersHorizontal,
  },
]

const EXISTING_GEAR_OPTIONS = [
  { id: 'smartphone', label: 'Smartphone' },
  { id: 'laptop_pc', label: 'Laptop / PC' },
  { id: 'monitor', label: 'External Monitor / TV' },
  { id: 'camera_mic', label: 'Camera / Mic' },
  { id: 'keyboard_mouse', label: 'Keyboard & Mouse' },
  { id: 'headset_audio', label: 'Headphones / Audio' },
  { id: 'ups', label: 'UPS / Inverter' },
]

const POPULAR_GAMES = [
  'EA Sports FC',
  'Call of Duty',
  'GTA V',
  'Valorant',
  'Fortnite',
  'Cyberpunk 2077',
  'Counter-Strike 2',
  'Minecraft',
]

const CREATOR_APPS = [
  'Premiere Pro',
  'DaVinci Resolve',
  'After Effects',
  'Photoshop',
  'Blender',
  'CapCut / Mobile',
]

export function BuildYourSetupMasterClient({
  initialSavedBuilds = [],
}: {
  initialSavedBuilds?: SavedBuildRecord[]
}) {
  const { addItem } = useCartStore()

  const [stage, setStage] = useState<1 | 2 | 3 | 4 | 5>(1)
  const [showSavedPanel, setShowSavedPanel] = useState(false)
  const [savedBuilds, setSavedBuilds] =
    useState<SavedBuildRecord[]>(initialSavedBuilds)

  const [consultationMode, setConsultationMode] = useState<
    'quick' | 'detailed' | 'professional'
  >('quick')
  const [setupType, setSetupType] = useState<SetupDeviceCategory>('laptop')
  const [selectedPurposes, setSelectedPurposes] = useState<string[]>([
    'programming',
  ])
  const [primaryPurpose, setPrimaryPurpose] = useState<string>('programming')

  const [budgetMax, setBudgetMax] = useState<string>('450000')
  const [budgetFlexibility, setBudgetFlexibility] = useState<
    'fixed' | 'somewhat_flexible' | 'flexible_if_worth_it'
  >('somewhat_flexible')
  const [valuePriority, setValuePriority] = useState<
    'balanced' | 'performance' | 'lowest_cost'
  >('balanced')
  const [conditionPreference, setConditionPreference] = useState<
    'any' | 'brand_new_only'
  >('any')
  const [existingEquipment, setExistingEquipment] = useState<string[]>([])
  const [powerBackupNeeded, setPowerBackupNeeded] = useState<boolean>(false)

  const [answers, setAnswers] = useState<Record<string, unknown>>({
    mobileOs: 'any',
    mobileStorage: '128_256',
    cameraStyle: 'any',
    peripheralFocus: 'any',
    gamingStyle: 'mixed',
    selectedGames: [] as string[],
    targetResolution: '1080p',
    fpsTarget: 'unsure',
    streamWhileGaming: 'no',
    creatorApps: [] as string[],
    videoResolution: '1080p',
    timelineComplexity: 'moderate',
    studentCourse: 'computer_science',
    runsVirtualMachines: 'no',
    usesDocker: 'no',
    devType: 'web_backend',
    cadDimension: 'both',
    cadComplexity: 'medium',
    aiLocation: 'cloud',
    dawWork: 'recording_mixing',
    screenSize: '15_16',
    batteryTarget: '6_8',
    upgradeability: 'ram_storage',
    storageTarget: '512_gb',
    noisePreference: 'balanced',
    expectedLifespan: '3_4_years',
    includeCompanion: 'no',
    preferredBrand: 'any',
    avoidBrands: '',
    customNotes: '',
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [budgetNotice, setBudgetNotice] = useState<string | undefined>()
  const [conflictNotice, setConflictNotice] = useState<string | undefined>()
  const [options, setOptions] = useState<SetupRecommendationOption[]>([])
  const [compareMode, setCompareMode] = useState(false)
  const [addedLaneId, setAddedLaneId] = useState<string | null>(null)
  const [revalidatingLane, setRevalidatingLane] = useState<string | null>(null)
  const [revalidationWarning, setRevalidationWarning] = useState<string | null>(
    null
  )
  const [savingLaneId, setSavingLaneId] = useState<string | null>(null)
  const [savedToast, setSavedToast] = useState<string | null>(null)
  const [copiedLaneId, setCopiedLaneId] = useState<string | null>(null)
  const [reportLaneId, setReportLaneId] = useState<string | null>(null)
  const [reportNote, setReportNote] = useState('')
  const [reportSent, setReportSent] = useState(false)

  function togglePurpose(id: string) {
    setSelectedPurposes((prev) => {
      const exists = prev.includes(id)
      const next = exists ? prev.filter((p) => p !== id) : [...prev, id]
      if (next.length === 0) return [id]
      if (!next.includes(primaryPurpose)) {
        setPrimaryPurpose(next[0])
      }
      return next
    })
  }

  function toggleExistingGear(id: string) {
    setExistingEquipment((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    )
  }

  function updateAnswer(key: string, value: unknown) {
    setAnswers((prev) => ({ ...prev, [key]: value }))
  }

  function toggleArrayAnswer(key: string, item: string) {
    setAnswers((prev) => {
      const current = Array.isArray(prev[key]) ? (prev[key] as string[]) : []
      const next = current.includes(item)
        ? current.filter((x) => x !== item)
        : [...current, item]
      return { ...prev, [key]: next }
    })
  }

  async function handleGenerateRecommendations() {
    setLoading(true)
    setError(null)
    setRevalidationWarning(null)

    const payload: SetupConsultationInput = {
      consultationMode,
      setupType,
      primaryPurpose,
      secondaryPurposes: selectedPurposes.filter((p) => p !== primaryPurpose),
      budgetMax: Number(budgetMax) || 0,
      budgetFlexibility,
      valuePriority,
      conditionPreference,
      existingEquipment,
      powerBackupNeeded,
      answers,
    }

    const res = await generateAdaptiveSetupRecommendations(payload)
    setLoading(false)

    if (!res.ok) {
      setError(res.error || 'Could not generate recommendations.')
      return
    }

    setBudgetNotice(res.budgetNotice)
    setConflictNotice(res.conflictNotice)
    setOptions(res.options)
    setStage(5)
  }

  function handleSwapItem(
    laneId: string,
    roleIndex: number,
    newProduct: CatalogProductSummary
  ) {
    setOptions((prev) =>
      prev.map((opt) => {
        if (opt.laneId !== laneId) return opt
        const updatedItems = opt.items.map((item, idx) => {
          if (idx !== roleIndex) return item
          const oldProduct = item.product
          const nextAlts = [
            oldProduct,
            ...item.alternatives.filter((a) => a.id !== newProduct.id),
          ]
          return {
            ...item,
            product: newProduct,
            alternatives: nextAlts,
          }
        })
        const nextTotal = updatedItems.reduce(
          (sum, i) => sum + Number(i.product.price || 0),
          0
        )
        const maxB = Number(budgetMax) || 0
        const ceiling =
          budgetFlexibility === 'fixed'
            ? maxB
            : budgetFlexibility === 'somewhat_flexible'
            ? Math.round(maxB * 1.1)
            : Math.round(maxB * 1.2)
        return {
          ...opt,
          headline:
            updatedItems.length > 1
              ? `${updatedItems[0].product.title} + ${updatedItems[1].product.title}`
              : updatedItems[0]?.product.title || opt.headline,
          totalPrice: nextTotal,
          withinBudget: maxB > 0 ? nextTotal <= ceiling : true,
          budgetDelta: maxB > 0 ? nextTotal - maxB : 0,
          items: updatedItems,
        }
      })
    )
  }

  async function handleAddSetupToCart(opt: SetupRecommendationOption) {
    setRevalidatingLane(opt.laneId)
    setRevalidationWarning(null)
    setError(null)

    const check = await revalidateSetupItemsAction(
      opt.items.map((i) => ({
        id: i.product.id,
        expectedPrice: i.product.price,
      }))
    )
    setRevalidatingLane(null)

    if (!check.ok) {
      setError(
        check.warnings.join(' ') ||
          'Selected items are no longer available in stock.'
      )
      return
    }

    if (check.warnings.length > 0) {
      setRevalidationWarning(check.warnings.join(' '))
    }

    for (const liveProd of check.validItems) {
      const imgs = Array.isArray(liveProd.images) ? liveProd.images : []
      addItem({
        id: String(liveProd.id),
        title: String(liveProd.title),
        price: Number(liveProd.price || 0),
        image: String(imgs[0] || ''),
        seller_id: String(liveProd.seller_id || ''),
        condition: String(liveProd.condition || 'used'),
        brand: String(liveProd.brand || ''),
        specs: (liveProd.specs || {}) as Record<string, unknown>,
      })
    }

    setAddedLaneId(opt.laneId)
    setTimeout(() => setAddedLaneId(null), 2500)
  }

  async function handleSaveBuild(opt: SetupRecommendationOption) {
    setSavingLaneId(opt.laneId)
    setSavedToast(null)
    const res = await saveSetupBuildAction({
      name: `${opt.laneLabel}: ${opt.headline}`,
      setupType,
      primaryPurpose,
      option: opt,
    })
    setSavingLaneId(null)
    if (res.ok && res.buildId) {
      setSavedBuilds((prev) => [
        {
          id: res.buildId!,
          name: `${opt.laneLabel}: ${opt.headline}`,
          setupType,
          primaryPurpose,
          totalPrice: opt.totalPrice,
          laneLabel: opt.laneLabel,
          compatibilityStatus: opt.compatibilityStatus,
          items: opt.items.map((i) => ({
            id: i.product.id,
            title: i.product.title,
            price: i.product.price,
            roleLabel: i.roleLabel,
          })),
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ])
      setSavedToast(`Saved "${opt.laneLabel}" to your account.`)
      setTimeout(() => setSavedToast(null), 3000)
    }
  }

  async function handleDeleteSaved(id: string) {
    await deleteSavedSetupBuildAction(id)
    setSavedBuilds((prev) => prev.filter((b) => b.id !== id))
  }

  async function handleCopySummary(opt: SetupRecommendationOption) {
    const lines = [
      `BenchTech Abuja — Build My Setup (${opt.laneLabel})`,
      `Configuration: ${opt.headline}`,
      `Estimated Total: ₦${opt.totalPrice.toLocaleString()}`,
      `Compatibility: ${opt.compatibilityStatus}`,
      '',
      'Items:',
      ...opt.items.map(
        (it) =>
          `- [${it.roleLabel}] ${it.product.title} — ₦${it.product.price.toLocaleString()} (${it.product.seller_name})`
      ),
    ].join('\n')

    try {
      await navigator.clipboard.writeText(lines)
      setCopiedLaneId(opt.laneId)
      setTimeout(() => setCopiedLaneId(null), 2000)
    } catch {}
  }

  async function handleSubmitReport(opt: SetupRecommendationOption) {
    if (!reportNote.trim()) return
    await reportSetupRecommendationIssueAction({
      laneId: opt.laneId,
      productIds: opt.items.map((i) => i.product.id),
      note: reportNote,
    })
    setReportNote('')
    setReportLaneId(null)
    setReportSent(true)
    setTimeout(() => setReportSent(false), 3000)
  }

  const hasGaming = selectedPurposes.includes('gaming')
  const hasCreator =
    selectedPurposes.includes('content_creation') ||
    selectedPurposes.includes('3d_animation')
  const hasStudent = selectedPurposes.includes('student')
  const hasProgramming =
    selectedPurposes.includes('programming') ||
    selectedPurposes.includes('cybersecurity')
  const hasCad = selectedPurposes.includes('engineering_cad')
  const hasAi = selectedPurposes.includes('ai_ml')
  const hasMusic = selectedPurposes.includes('music_production')
  const isDetailedOrPro =
    consultationMode === 'detailed' || consultationMode === 'professional'
  const isComputer =
    setupType === 'laptop' ||
    setupType === 'laptop_workstation' ||
    setupType === 'desktop' ||
    setupType === 'mini_pc'

  const compatBadgeClass = (status: SetupRecommendationOption['compatibilityStatus']) => {
    if (status === 'Verified Compatible') {
      return 'text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40'
    }
    if (status === 'Compatible with Condition') {
      return 'text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40'
    }
    return 'text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800'
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-8 border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge className="bg-blue-600/20 text-blue-300 border border-blue-500/30 text-[10px] font-bold uppercase tracking-wider">
            Adaptive Setup Consultant
          </Badge>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSavedPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5 text-blue-400" />
              <span>Saved Builds ({savedBuilds.length})</span>
            </button>
            <span className="text-xs text-slate-400 font-semibold">
              Stage {stage} of 5
            </span>
          </div>
        </div>

        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Build My Setup
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Tell us what you need to do. We ask only the questions relevant to your workload, check real compatibility and missing specs honestly, and match live Abuja listings within your budget.
          </p>
        </div>

        {/* Stage Bar — horizontally scrollable on narrow Android screens */}
        <div className="overflow-x-auto pb-1 -mx-1 px-1">
          <div className="grid grid-cols-5 gap-2 min-w-[460px] sm:min-w-0 pt-1">
            {[
              { num: 1, label: '1. Setup Type' },
              { num: 2, label: '2. Purpose' },
              { num: 3, label: '3. Workload' },
              { num: 4, label: '4. Budget & Gear' },
              { num: 5, label: '5. Matches' },
            ].map((s) => (
              <button
                key={s.num}
                type="button"
                onClick={() => {
                  if (s.num < stage) setStage(s.num as 1 | 2 | 3 | 4 | 5)
                }}
                className={`text-left p-2.5 rounded-xl border transition text-[11px] font-bold ${
                  stage === s.num
                    ? 'border-blue-500 bg-blue-600/25 text-white'
                    : stage > s.num
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 cursor-pointer'
                    : 'border-slate-800 bg-slate-900/50 text-slate-500 cursor-default'
                }`}
              >
                <span className="truncate block">{s.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Private Saved Builds Drawer */}
      {showSavedPanel && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-blue-600" />
              <span>Your Private Saved Builds</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowSavedPanel(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          {savedBuilds.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
              No saved builds yet. Generate recommendations and click Save Build on any lane.
            </p>
          ) : (
            <div className="space-y-2.5">
              {savedBuilds.map((b) => (
                <div
                  key={b.id}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      {b.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      ₦{b.totalPrice.toLocaleString()} • {b.compatibilityStatus} •{' '}
                      {b.items.length} item(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {b.items[0] && (
                      <Link href={`/products/${b.items[0].id}`}>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 rounded-xl text-xs font-bold cursor-pointer"
                        >
                          View Lead Item
                        </Button>
                      </Link>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeleteSaved(b.id)}
                      aria-label="Delete saved build"
                      className="h-9 w-9 p-0 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* STAGE 1: SETUP TYPE & CONSULTATION DEPTH */}
      {stage === 1 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-6">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              1. Choose your setup type
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Not sure about technical specifications? That&apos;s fine — every technical question has a &quot;Recommend for me&quot; option.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SETUP_TYPES.map((st) => {
              const Icon = st.icon
              const active = setupType === st.id
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSetupType(st.id)}
                  className={`p-4 rounded-2xl border text-left transition flex items-start gap-3 cursor-pointer ${
                    active
                      ? 'border-2 border-blue-600 bg-blue-50/40 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:border-slate-300'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <span className="text-sm font-black text-slate-900 dark:text-white block">
                      {st.label}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed block">
                      {st.desc}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Consultation Depth
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {[
                {
                  id: 'quick',
                  label: 'Quick Build (~1–2 min)',
                  desc: 'Essential setup type, primary workload, and budget.',
                },
                {
                  id: 'detailed',
                  label: 'Detailed Consultation (~3 min)',
                  desc: 'Adds display, battery, storage, brand preferences, and upgradeability.',
                },
                {
                  id: 'professional',
                  label: 'Professional Workflow (~5 min)',
                  desc: 'Deep follow-ups for codecs, VMs/Docker, CAD scale, local AI, and acoustics.',
                },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    setConsultationMode(m.id as 'quick' | 'detailed' | 'professional')
                  }
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                    consultationMode === m.id
                      ? 'border-2 border-blue-600 bg-blue-50/40 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <span className="font-bold text-slate-900 dark:text-white block">
                    {m.label}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                    {m.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="button"
              onClick={() => setStage(2)}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-11 px-6 gap-1.5 cursor-pointer"
            >
              <span>Continue to Purpose</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STAGE 2: MULTI-SELECT PURPOSE & PRIMARY PRIORITY */}
      {stage === 2 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-6">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              2. What will you mainly use this setup for?
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select one or more workloads and mark which one matters most. Irrelevant specialist questions will stay hidden.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {PURPOSE_CATEGORIES.map((cat) => {
              const Icon = cat.icon
              const isSelected = selectedPurposes.includes(cat.id)
              const isPrimary = primaryPurpose === cat.id

              return (
                <div
                  key={cat.id}
                  onClick={() => togglePurpose(cat.id)}
                  className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between gap-2.5 cursor-pointer ${
                    isSelected
                      ? 'border-2 border-blue-600 bg-blue-50/40 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                        <Icon className="w-4 h-4" />
                      </div>
                      {isSelected && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setPrimaryPurpose(cat.id)
                          }}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                            isPrimary
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {isPrimary ? 'Primary Use' : 'Set Primary'}
                        </button>
                      )}
                    </div>

                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      {cat.label}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {cat.desc}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStage(1)}
              className="text-xs font-bold rounded-xl h-11 px-4 gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </Button>
            <Button
              type="button"
              onClick={() => setStage(3)}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-11 px-6 gap-1.5 cursor-pointer"
            >
              <span>Continue to Workload Details</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STAGE 3: CONDITIONAL ADAPTIVE WORKLOAD QUESTIONS */}
      {stage === 3 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-6 text-xs">
          <div className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                3. Tailored Workload &amp; Hardware Questions
              </h2>
              <Badge variant="outline" className="text-[10px] font-bold capitalize">
                {consultationMode} Mode
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing only questions relevant to{' '}
              <strong className="capitalize text-slate-800 dark:text-slate-200">
                {setupType.replace(/_/g, ' ')}
              </strong>{' '}
              and{' '}
              <strong className="capitalize text-slate-800 dark:text-slate-200">
                {selectedPurposes.map((p) => p.replace(/_/g, ' ')).join(', ')}
              </strong>
              .
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* GAMING BRANCH */}
            {hasGaming && (
              <>
                <div className="sm:col-span-2 space-y-2">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Which games do you play? (Optional multi-select)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {POPULAR_GAMES.map((game) => {
                      const active = (
                        (answers.selectedGames as string[]) || []
                      ).includes(game)
                      return (
                        <button
                          key={game}
                          type="button"
                          onClick={() => toggleArrayAnswer('selectedGames', game)}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                            active
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {game}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Target Gaming Resolution
                  </label>
                  <select
                    value={String(answers.targetResolution || '1080p')}
                    onChange={(e) =>
                      updateAnswer('targetResolution', e.target.value)
                    }
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="1080p">1080p Full HD (Best value &amp; high FPS)</option>
                    <option value="1440p">1440p QHD (Sharp detail + smooth play)</option>
                    <option value="4k">4K Ultra HD (Demanding GPU tier)</option>
                    <option value="unsure">I don&apos;t know — recommend for me</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Will you stream or record while gaming?
                  </label>
                  <select
                    value={String(answers.streamWhileGaming || 'no')}
                    onChange={(e) =>
                      updateAnswer('streamWhileGaming', e.target.value)
                    }
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="no">No — gaming only</option>
                    <option value="record">Record gameplay clips</option>
                    <option value="stream">Yes — live stream + game simultaneously</option>
                  </select>
                </div>
              </>
            )}

            {/* CONTENT CREATION / 3D BRANCH */}
            {hasCreator && (
              <>
                <div className="sm:col-span-2 space-y-2">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Primary Creative Software
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {CREATOR_APPS.map((app) => {
                      const active = (
                        (answers.creatorApps as string[]) || []
                      ).includes(app)
                      return (
                        <button
                          key={app}
                          type="button"
                          onClick={() => toggleArrayAnswer('creatorApps', app)}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                            active
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {app}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Typical Footage Resolution
                  </label>
                  <select
                    value={String(answers.videoResolution || '1080p')}
                    onChange={(e) =>
                      updateAnswer('videoResolution', e.target.value)
                    }
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="1080p">1080p (YouTube / Reels / TikTok)</option>
                    <option value="4k">4K Timelines &amp; Colour Grading</option>
                    <option value="6k_8k">6K / 8K RAW or Heavy VFX</option>
                    <option value="unsure">I don&apos;t know — recommend for me</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Timeline &amp; Effects Complexity
                  </label>
                  <select
                    value={String(answers.timelineComplexity || 'moderate')}
                    onChange={(e) =>
                      updateAnswer('timelineComplexity', e.target.value)
                    }
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="basic">Basic cuts &amp; social edits</option>
                    <option value="moderate">Multi-track + colour grading</option>
                    <option value="heavy">Heavy VFX / 3D rendering</option>
                    <option value="unsure">I don&apos;t know — recommend for me</option>
                  </select>
                </div>
              </>
            )}

            {/* STUDENT BRANCH */}
            {hasStudent && (
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
                  Course / Field of Study
                </label>
                <select
                  value={String(answers.studentCourse || 'computer_science')}
                  onChange={(e) => updateAnswer('studentCourse', e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                >
                  <option value="computer_science">Computer Science / IT</option>
                  <option value="cybersecurity">Cybersecurity (VMs &amp; Labs)</option>
                  <option value="engineering_arch">Engineering / Architecture</option>
                  <option value="design_media">Design / Mass Comm</option>
                  <option value="business_law_med">Business / Accounting / Law / Medicine</option>
                  <option value="general_student">Other / Secondary School</option>
                </select>
              </div>
            )}

            {/* PROGRAMMING / CYBERSECURITY BRANCH */}
            {(hasProgramming ||
              answers.studentCourse === 'cybersecurity' ||
              answers.studentCourse === 'computer_science') && (
              <>
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Development / Lab Focus
                  </label>
                  <select
                    value={String(answers.devType || 'web_backend')}
                    onChange={(e) => updateAnswer('devType', e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="web_backend">Web / Backend / Full-Stack (CPU &amp; RAM priority)</option>
                    <option value="mobile">Mobile App Dev (Android Studio / Emulators)</option>
                    <option value="cyber_labs">Cybersecurity / Virtual Labs</option>
                    <option value="game_dev">Game Dev (Unity / Unreal — needs GPU)</option>
                    <option value="unsure">General learning — recommend for me</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Run Virtual Machines or Docker Containers?
                  </label>
                  <select
                    value={String(answers.runsVirtualMachines || 'no')}
                    onChange={(e) =>
                      updateAnswer('runsVirtualMachines', e.target.value)
                    }
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="no">No — ordinary IDEs &amp; browser</option>
                    <option value="yes">Yes — 16GB–32GB RAM &amp; fast SSD recommended</option>
                    <option value="unsure">Not sure</option>
                  </select>
                  <p className="text-[11px] text-slate-400">
                    Why this matters: VMs and Docker consume RAM rapidly; ordinary web dev does not require an expensive gaming GPU.
                  </p>
                </div>
              </>
            )}

            {/* CAD / ENGINEERING BRANCH */}
            {hasCad && (
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
                  CAD / Revit Project Complexity
                </label>
                <select
                  value={String(answers.cadComplexity || 'medium')}
                  onChange={(e) => updateAnswer('cadComplexity', e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                >
                  <option value="small">Light 2D drafting (AutoCAD)</option>
                  <option value="medium">Medium 3D models / SketchUp / Revit</option>
                  <option value="large">Large Revit assemblies / SolidWorks rendering</option>
                  <option value="unsure">I don&apos;t know — recommend for me</option>
                </select>
              </div>
            )}

            {/* AI / ML BRANCH */}
            {hasAi && (
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
                  Cloud AI Tools vs. Local GPU Models
                </label>
                <select
                  value={String(answers.aiLocation || 'cloud')}
                  onChange={(e) => updateAnswer('aiLocation', e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                >
                  <option value="cloud">Mainly cloud APIs / Colab (no heavy local GPU needed)</option>
                  <option value="local">Local model inference / training (CUDA GPU &amp; VRAM priority)</option>
                  <option value="unsure">Learning / experimentation — recommend conservatively</option>
                </select>
              </div>
            )}

            {/* MUSIC PRODUCTION BRANCH */}
            {hasMusic && (
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300 block">
                  Audio / DAW Workflow
                </label>
                <select
                  value={String(answers.dawWork || 'recording_mixing')}
                  onChange={(e) => updateAnswer('dawWork', e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                >
                  <option value="beat_making">Beat production &amp; vocals</option>
                  <option value="recording_mixing">Multi-track recording &amp; mixing (quiet cooling priority)</option>
                  <option value="heavy_vst">Large orchestral sample libraries (32GB+ RAM &amp; fast SSD)</option>
                </select>
              </div>
            )}

            {/* DEVICE-TYPE SPECIFIC FIELDS */}
            {setupType === 'phone_mobile' && (
              <>
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Preferred Mobile Ecosystem
                  </label>
                  <select
                    value={String(answers.mobileOs || 'any')}
                    onChange={(e) => updateAnswer('mobileOs', e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="any">No preference — best value in budget</option>
                    <option value="ios">Apple iOS (iPhone / iPad)</option>
                    <option value="android">Android (Samsung Galaxy, Pixel, etc.)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Target Storage
                  </label>
                  <select
                    value={String(answers.mobileStorage || '128_256')}
                    onChange={(e) =>
                      updateAnswer('mobileStorage', e.target.value)
                    }
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="128_256">128GB – 256GB (Balanced daily &amp; video)</option>
                    <option value="512_plus">512GB+ (Heavy 4K footage)</option>
                    <option value="unsure">I don&apos;t know — recommend for me</option>
                  </select>
                </div>
              </>
            )}

            {isComputer && (
              <>
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Preferred Screen Size
                  </label>
                  <select
                    value={String(answers.screenSize || '15_16')}
                    onChange={(e) => updateAnswer('screenSize', e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="13_14">13&quot; – 14&quot; (Compact &amp; Portable)</option>
                    <option value="15_16">15&quot; – 16&quot; (Balanced Workspace)</option>
                    <option value="17_plus">17&quot;+ or External 24&quot;+ Display</option>
                    <option value="unsure">I don&apos;t know — recommend for me</option>
                  </select>
                </div>

                {(setupType === 'laptop' || setupType === 'laptop_workstation') && (
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      Battery Life Target
                    </label>
                    <select
                      value={String(answers.batteryTarget || '6_8')}
                      onChange={(e) =>
                        updateAnswer('batteryTarget', e.target.value)
                      }
                      className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                    >
                      <option value="4_6">4–6 hours (Mainly plugged in)</option>
                      <option value="6_8">6–8 hours (Standard workday)</option>
                      <option value="8_plus">8+ hours (All-day mobile / Abuja power resilience)</option>
                      <option value="unsure">I don&apos;t know — recommend for me</option>
                    </select>
                  </div>
                )}
              </>
            )}

            {/* DETAILED & PROFESSIONAL EXTRA QUESTIONS */}
            {isDetailedOrPro && (
              <>
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Storage Requirement
                  </label>
                  <select
                    value={String(answers.storageTarget || '512_gb')}
                    onChange={(e) =>
                      updateAnswer('storageTarget', e.target.value)
                    }
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="256_gb">256GB (Light documents &amp; cloud)</option>
                    <option value="512_gb">512GB (Balanced apps &amp; media)</option>
                    <option value="1tb_plus">1TB+ (Games, videos, VMs, or large files)</option>
                    <option value="unsure">Recommend for me</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Preferred Brand (Optional)
                  </label>
                  <select
                    value={String(answers.preferredBrand || 'any')}
                    onChange={(e) =>
                      updateAnswer('preferredBrand', e.target.value)
                    }
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <option value="any">No brand preference</option>
                    <option value="Apple">Apple</option>
                    <option value="Dell">Dell</option>
                    <option value="HP">HP</option>
                    <option value="Lenovo">Lenovo</option>
                    <option value="ASUS">ASUS</option>
                    <option value="Samsung">Samsung</option>
                    <option value="Sony">Sony</option>
                    <option value="DJI">DJI</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-300 block">
                    Brands to Avoid (Optional)
                  </label>
                  <input
                    type="text"
                    value={String(answers.avoidBrands || '')}
                    onChange={(e) => updateAnswer('avoidBrands', e.target.value)}
                    placeholder="e.g. Acer, HP (comma-separated)"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-base sm:text-xs"
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 dark:text-slate-300 block">
                Include Companion Display or Peripheral?
              </label>
              <select
                value={String(answers.includeCompanion || 'no')}
                onChange={(e) =>
                  updateAnswer('includeCompanion', e.target.value)
                }
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
              >
                <option value="no">Focus on the primary device</option>
                <option value="yes">Yes — pair with a compatible monitor or accessory</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-300 block">
              Specific Model, Keyword, or Special Requirement (Optional)
            </label>
            <input
              type="text"
              value={String(answers.customNotes || '')}
              onChange={(e) => updateAnswer('customNotes', e.target.value)}
              placeholder="e.g. MacBook Pro M2, ThinkPad 16GB, DJI Osmo Pocket, PS5, quiet studio fan..."
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium text-base sm:text-xs"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStage(2)}
              className="text-xs font-bold rounded-xl h-11 px-4 gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </Button>
            <Button
              type="button"
              onClick={() => setStage(4)}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-11 px-6 gap-1.5 cursor-pointer"
            >
              <span>Continue to Budget &amp; Existing Gear</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STAGE 4: BUDGET, EXISTING EQUIPMENT & POWER BACKUP */}
      {stage === 4 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-6 text-xs">
          <div className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-4">
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              4. Budget, Existing Gear &amp; Power Protection
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              We calculate totals strictly from live Abuja listings and avoid recommending gear you already own.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 dark:text-slate-300 block">
                Maximum Total Budget (₦)
              </label>
              <input
                type="number"
                min={10000}
                step={5000}
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                placeholder="e.g. 450000"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-base sm:text-sm font-black text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 dark:text-slate-300 block">
                Budget Flexibility
              </label>
              <select
                value={budgetFlexibility}
                onChange={(e) =>
                  setBudgetFlexibility(
                    e.target.value as
                      | 'fixed'
                      | 'somewhat_flexible'
                      | 'flexible_if_worth_it'
                  )
                }
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold"
              >
                <option value="fixed">Strict Maximum — Do not exceed</option>
                <option value="somewhat_flexible">
                  Somewhat Flexible (Up to +10% if worthwhile)
                </option>
                <option value="flexible_if_worth_it">
                  Flexible (+20% for a clear performance step)
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 dark:text-slate-300 block">
                Priority
              </label>
              <select
                value={valuePriority}
                onChange={(e) =>
                  setValuePriority(
                    e.target.value as 'balanced' | 'performance' | 'lowest_cost'
                  )
                }
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium"
              >
                <option value="balanced">Best Value &amp; Balance</option>
                <option value="performance">Best Performance</option>
                <option value="lowest_cost">Lowest Sensible Cost</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 dark:text-slate-300 block">
                Condition Preference
              </label>
              <select
                value={conditionPreference}
                onChange={(e) =>
                  setConditionPreference(
                    e.target.value as 'any' | 'brand_new_only'
                  )
                }
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-medium"
              >
                <option value="any">
                  Brand New or Verified Foreign/Open-Box Used
                </option>
                <option value="brand_new_only">Brand New (Sealed) Only</option>
              </select>
            </div>
          </div>

          {/* Power Backup / UPS Toggle (Spec §5.1 & §6) */}
          <label className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={powerBackupNeeded}
              onChange={(e) => setPowerBackupNeeded(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-blue-600"
            />
            <div className="space-y-0.5">
              <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>Include UPS / Surge Protection for Power Interruptions</span>
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                Checks live inventory for compatible backup power or explicitly flags if none is currently in stock.
              </span>
            </div>
          </label>

          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="font-bold text-slate-700 dark:text-slate-300 block">
              Equipment you already own (we will avoid duplicates)
            </label>
            <div className="flex flex-wrap gap-2">
              {EXISTING_GEAR_OPTIONS.map((gear) => {
                const checked = existingEquipment.includes(gear.id)
                return (
                  <button
                    key={gear.id}
                    type="button"
                    onClick={() => toggleExistingGear(gear.id)}
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      checked
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {gear.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStage(3)}
              className="text-xs font-bold rounded-xl h-11 px-4 gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </Button>

            <Button
              type="button"
              disabled={loading}
              onClick={handleGenerateRecommendations}
              className="bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl h-11 px-6 gap-2 cursor-pointer shadow-md"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Matching Abuja Inventory...</span>
                </>
              ) : (
                <>
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>Match Live Abuja Setups</span>
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* STAGE 5: VALIDATED RECOMMENDATION LANES + SIDE-BY-SIDE COMPARE + SAVE/EXPORT */}
      {stage === 5 && (
        <div className="space-y-5">
          {/* Controls Toolbar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStage(3)}
                className="rounded-xl font-bold h-10 gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Edit Answers</span>
              </Button>
              {options.length > 1 && (
                <Button
                  type="button"
                  variant={compareMode ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setCompareMode((v) => !v)}
                  className="rounded-xl font-bold h-10 gap-1.5 cursor-pointer"
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>{compareMode ? 'Card View' : 'Compare Side-by-Side'}</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                step={25000}
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                aria-label="Adjust target budget"
                className="h-10 w-32 sm:w-36 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-black text-base sm:text-xs"
              />
              <Button
                type="button"
                size="sm"
                disabled={loading}
                onClick={handleGenerateRecommendations}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl h-10 px-4 gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Recalculate</span>
              </Button>
            </div>
          </div>

          {savedToast && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedToast}</span>
            </div>
          )}

          {reportSent && (
            <div className="p-3.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs font-bold text-blue-700 dark:text-blue-300">
              Feedback logged for our catalog team. Thank you for helping keep specifications accurate.
            </div>
          )}

          {revalidationWarning && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Live catalog update: {revalidationWarning}</span>
            </div>
          )}

          {conflictNotice && (
            <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 font-semibold flex items-start gap-2.5">
              <HelpCircle className="w-4 h-4 shrink-0 text-blue-600 mt-0.5" />
              <span>{conflictNotice}</span>
            </div>
          )}

          {budgetNotice && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 font-semibold flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
              <span>{budgetNotice}</span>
            </div>
          )}

          {options.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center space-y-3">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
              <p className="text-sm font-black text-slate-900 dark:text-white">
                No configuration fits your strict constraints right now
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Adjust your budget above or switch Budget Flexibility to &quot;Somewhat Flexible&quot; to inspect the closest available live listings.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => setStage(4)}
                className="rounded-xl h-10 text-xs font-bold cursor-pointer"
              >
                Adjust Budget &amp; Preferences
              </Button>
            </div>
          ) : compareMode ? (
            /* SIDE-BY-SIDE COMPARISON TABLE (Spec §9.3) */
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xs overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                    <th className="p-4 font-black uppercase text-[10px] text-slate-400 w-40">
                      Comparison
                    </th>
                    {options.map((opt) => (
                      <th key={opt.laneId} className="p-4 border-l border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] font-black uppercase text-blue-600 block">
                          {opt.laneLabel}
                        </span>
                        <span className="text-sm font-black text-slate-900 dark:text-white block mt-0.5">
                          {opt.headline}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  <tr>
                    <td className="p-4 font-bold text-slate-500">Estimated Total</td>
                    {options.map((opt) => (
                      <td key={opt.laneId} className="p-4 border-l border-slate-100 dark:border-slate-800 font-black text-base text-blue-600 dark:text-blue-400">
                        ₦{opt.totalPrice.toLocaleString()}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-slate-500">Compatibility</td>
                    {options.map((opt) => (
                      <td key={opt.laneId} className="p-4 border-l border-slate-100 dark:border-slate-800">
                        <Badge variant="outline" className={`text-[10px] font-bold ${compatBadgeClass(opt.compatibilityStatus)}`}>
                          {opt.compatibilityStatus}
                        </Badge>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-slate-500">Included Items</td>
                    {options.map((opt) => (
                      <td key={opt.laneId} className="p-4 border-l border-slate-100 dark:border-slate-800 space-y-1.5">
                        {opt.items.map((it) => (
                          <div key={it.product.id}>
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {it.product.title}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              ₦{it.product.price.toLocaleString()} • {it.product.condition.replace(/_/g, ' ')}
                            </span>
                          </div>
                        ))}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-slate-500">Limitations / Notes</td>
                    {options.map((opt) => (
                      <td key={opt.laneId} className="p-4 border-l border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                        {opt.knownLimitations.map((l, i) => (
                          <p key={i}>• {l}</p>
                        ))}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-4 font-bold text-slate-500">Action</td>
                    {options.map((opt) => (
                      <td key={opt.laneId} className="p-4 border-l border-slate-100 dark:border-slate-800">
                        <Button
                          type="button"
                          onClick={() => handleAddSetupToCart(opt)}
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold h-10 rounded-xl cursor-pointer"
                        >
                          Add to Cart
                        </Button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
              {options.map((opt) => (
                <div
                  key={opt.laneId}
                  className={`bg-white dark:bg-slate-900 border rounded-3xl p-5 flex flex-col justify-between space-y-5 shadow-xs ${
                    opt.laneId === 'balanced'
                      ? 'border-2 border-blue-600'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge
                        className={`text-[10px] font-black uppercase ${
                          opt.laneId === 'balanced'
                            ? 'bg-blue-600 text-white'
                            : opt.laneId === 'performance'
                            ? 'bg-purple-600 text-white'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {opt.laneLabel}
                      </Badge>

                      <Badge
                        variant="outline"
                        className={`text-[10px] font-bold ${compatBadgeClass(
                          opt.compatibilityStatus
                        )}`}
                      >
                        {opt.compatibilityStatus}
                      </Badge>
                    </div>

                    <div>
                      <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug">
                        {opt.headline}
                      </h3>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-2xl font-black text-blue-600 dark:text-blue-400">
                          ₦{opt.totalPrice.toLocaleString()}
                        </span>
                        <span className="text-[11px] text-slate-400 font-semibold">
                          Est. Total ({opt.withinBudget ? 'Within Target' : 'Above Target'})
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {opt.whyItFits}
                    </p>

                    <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                        Live Abuja Catalog Items
                      </span>

                      {opt.items.map((entry, idx) => (
                        <div
                          key={`${entry.product.id}-${idx}`}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 space-y-2 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400 block">
                                {entry.roleLabel}
                                {entry.optional ? ' (Optional)' : ''}
                              </span>
                              <Link
                                href={`/products/${entry.product.id}`}
                                target="_blank"
                                className="font-bold text-slate-900 dark:text-white hover:underline line-clamp-1"
                              >
                                {entry.product.title}
                              </Link>
                              <span className="text-[11px] text-slate-400 capitalize block">
                                {entry.product.condition.replace(/_/g, ' ')} •{' '}
                                {entry.product.seller_name}
                                {entry.product.seller_verified ? ' (Verified)' : ''}
                              </span>
                            </div>
                            <span className="font-black text-slate-900 dark:text-white shrink-0">
                              ₦{entry.product.price.toLocaleString()}
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {entry.reason}
                          </p>

                          {entry.alternatives.length > 0 && (
                            <div className="pt-1">
                              <select
                                value=""
                                onChange={(e) => {
                                  const chosen = entry.alternatives.find(
                                    (a) => a.id === e.target.value
                                  )
                                  if (chosen) {
                                    handleSwapItem(opt.laneId, idx, chosen)
                                  }
                                }}
                                className="w-full h-9 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-[11px] font-semibold"
                              >
                                <option value="">
                                  Swap item ({entry.alternatives.length} live alternatives)...
                                </option>
                                {entry.alternatives.map((alt) => (
                                  <option key={alt.id} value={alt.id}>
                                    {alt.title} — ₦{alt.price.toLocaleString()}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                      {opt.expectedCapabilities.map((cap, i) => (
                        <p
                          key={i}
                          className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{cap}</span>
                        </p>
                      ))}
                      {opt.compatibilityNotes.map((note, i) => (
                        <p
                          key={`cn-${i}`}
                          className="flex items-start gap-1.5 text-slate-500 dark:text-slate-400"
                        >
                          <HelpCircle className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
                          <span>{note}</span>
                        </p>
                      ))}
                      {opt.knownLimitations.map((lim, i) => (
                        <p
                          key={`lim-${i}`}
                          className="flex items-start gap-1.5 text-amber-700 dark:text-amber-300"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                          <span>{lim}</span>
                        </p>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <Button
                      type="button"
                      disabled={revalidatingLane === opt.laneId}
                      onClick={() => handleAddSetupToCart(opt)}
                      className={`w-full h-11 font-bold text-xs rounded-xl gap-1.5 cursor-pointer ${
                        addedLaneId === opt.laneId
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      {revalidatingLane === opt.laneId ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Revalidating Stock &amp; Price...</span>
                        </>
                      ) : addedLaneId === opt.laneId ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Added Setup to Cart</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-4 h-4" />
                          <span>Add Setup to Cart</span>
                        </>
                      )}
                    </Button>

                    <div className="grid grid-cols-3 gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={savingLaneId === opt.laneId}
                        onClick={() => handleSaveBuild(opt)}
                        className="h-9 text-[11px] font-bold rounded-xl gap-1 cursor-pointer"
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopySummary(opt)}
                        className="h-9 text-[11px] font-bold rounded-xl gap-1 cursor-pointer"
                      >
                        {copiedLaneId === opt.laneId ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedLaneId === opt.laneId ? 'Copied' : 'Share'}</span>
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setReportLaneId(
                            reportLaneId === opt.laneId ? null : opt.laneId
                          )
                        }
                        className="h-9 text-[11px] font-bold rounded-xl gap-1 text-slate-500 cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Report</span>
                      </Button>
                    </div>

                    {reportLaneId === opt.laneId && (
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2">
                        <input
                          type="text"
                          value={reportNote}
                          onChange={(e) => setReportNote(e.target.value)}
                          placeholder="Wrong spec or bad match? Tell us..."
                          className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleSubmitReport(opt)}
                          className="w-full h-8 text-xs font-bold bg-slate-900 text-white rounded-lg cursor-pointer"
                        >
                          Submit Spec Feedback
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
