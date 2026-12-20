'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { X, Send, ArrowRight, Loader2 } from 'lucide-react'

const DISMISS_STORAGE_KEY = 'benchtech_ai_helper_dismissed'
const DAILY_STATE_KEY = 'benchtech_ai_helper_daily'
const MAX_APPEARANCES_PER_DAY = 3
const COOLDOWN_MS = 45 * 60 * 1000 // Minimum 45 minutes between appearances

function getTodayDateKey(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function readDailyState(): { date: string; count: number; lastShownAt: number } {
  const today = getTodayDateKey()
  try {
    const raw = localStorage.getItem(DAILY_STATE_KEY)
    if (!raw) return { date: today, count: 0, lastShownAt: 0 }
    const parsed = JSON.parse(raw) as {
      date?: string
      count?: number
      lastShownAt?: number
    }
    if (parsed.date !== today) {
      return { date: today, count: 0, lastShownAt: 0 }
    }
    return {
      date: today,
      count: Math.max(0, Number(parsed.count || 0)),
      lastShownAt: Math.max(0, Number(parsed.lastShownAt || 0)),
    }
  } catch {
    return { date: today, count: 0, lastShownAt: 0 }
  }
}

function recordAppearance(): void {
  try {
    const state = readDailyState()
    localStorage.setItem(
      DAILY_STATE_KEY,
      JSON.stringify({
        date: state.date,
        count: state.count + 1,
        lastShownAt: Date.now(),
      })
    )
  } catch {}
}

const ALLOWED_PREFIXES = [
  '/',
  '/feed',
  '/products',
  '/deals',
  '/sellers',
  '/compare',
  '/build',
]

function isAllowedRoute(pathname: string | null): boolean {
  if (!pathname) return false
  if (pathname === '/') return true
  return ALLOWED_PREFIXES.some(
    (prefix) => prefix !== '/' && pathname.startsWith(prefix)
  )
}

interface MiniRecommendation {
  id: string
  title: string
  price: number
}

interface MiniMessage {
  role: 'user' | 'assistant'
  content: string
  products?: MiniRecommendation[]
}

function CuteBotAvatar({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Cute antenna */}
      <line
        x1="22"
        y1="7"
        x2="22"
        y2="12"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="22" cy="5.5" r="2.6" fill="#38BDF8" />

      {/* Little side ears */}
      <rect x="4" y="19" width="4" height="10" rx="2" fill="#93C5FD" />
      <rect x="36" y="19" width="4" height="10" rx="2" fill="#93C5FD" />

      {/* Head shell */}
      <rect
        x="8"
        y="12"
        width="28"
        height="24"
        rx="10"
        fill="white"
        fillOpacity="0.96"
      />

      {/* Visor */}
      <rect x="12" y="16.5" width="20" height="14" rx="6" fill="#0F172A" />

      {/* Cute blinking eyes */}
      <circle
        cx="17.5"
        cy="22.5"
        r="2.2"
        fill="#38BDF8"
        className="animate-benchbot-eye"
      />
      <circle
        cx="26.5"
        cy="22.5"
        r="2.2"
        fill="#38BDF8"
        className="animate-benchbot-eye"
      />

      {/* Friendly tiny smile */}
      <path
        d="M19 26.5C20.2 27.9 23.8 27.9 25 26.5"
        stroke="#7DD3FC"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function FloatingAiHelper() {
  const pathname = usePathname()
  const [visible, setVisible] = useState(false)
  const [fadingOut, setFadingOut] = useState(false)
  const [showBubble, setShowBubble] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [needsSignIn, setNeedsSignIn] = useState(false)
  const [messages, setMessages] = useState<MiniMessage[]>([])

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const bubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const unmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const eligible = isAllowedRoute(pathname)

  const clearTimers = () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current)
    if (unmountTimerRef.current) clearTimeout(unmountTimerRef.current)
  }

  // Schedule gentle entrance on eligible shopping pages (max 3x/day, 45m cooldown, never if permanently dismissed)
  useEffect(() => {
    clearTimers()

    if (!eligible) {
      setVisible(false)
      setIsOpen(false)
      return
    }

    try {
      if (localStorage.getItem(DISMISS_STORAGE_KEY) === '1') {
        return
      }
      const daily = readDailyState()
      if (daily.count >= MAX_APPEARANCES_PER_DAY) {
        return
      }
      if (daily.lastShownAt > 0 && Date.now() - daily.lastShownAt < COOLDOWN_MS) {
        return
      }
    } catch {
      return
    }

    const enterTimer = setTimeout(() => {
      recordAppearance()
      setFadingOut(false)
      setVisible(true)
      setShowBubble(true)

      // Hide tiny speech bubble after 4.5s
      bubbleTimerRef.current = setTimeout(() => {
        setShowBubble(false)
      }, 4500)
    }, 2200)

    return () => {
      clearTimeout(enterTimer)
      clearTimers()
    }
  }, [eligible, pathname])

  // Auto-fade away after a short stay (~16s) whenever unopened and unhovered
  useEffect(() => {
    if (!visible || isOpen || isHovered) {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
      return
    }

    hideTimerRef.current = setTimeout(() => {
      setShowBubble(false)
      setFadingOut(true)
      unmountTimerRef.current = setTimeout(() => {
        setVisible(false)
      }, 380)
    }, 16000)

    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    }
  }, [visible, isOpen, isHovered])

  const handleRemovePermanently = (e?: React.MouseEvent) => {
    e?.stopPropagation()
    clearTimers()
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, '1')
    } catch {}
    setIsOpen(false)
    setShowBubble(false)
    setFadingOut(true)
    unmountTimerRef.current = setTimeout(() => {
      setVisible(false)
    }, 260)
  }

  const sendPrompt = async (promptText: string) => {
    const cleaned = promptText.trim()
    if (!cleaned || loading) return

    const nextMessages: MiniMessage[] = [
      ...messages,
      { role: 'user', content: cleaned },
    ]
    setMessages(nextMessages)
    setInput('')
    setLoading(true)
    setNeedsSignIn(false)

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      })

      if (res.status === 401) {
        setNeedsSignIn(true)
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: 'Sign in to get personalized recommendations from live Abuja listings.',
          },
        ])
        return
      }

      const data = await res.json().catch(() => ({}))
      const replyText =
        data.message ||
        data.reply ||
        'Tell me your budget and what device you need, and I can match available listings.'
      const recs = Array.isArray(data.products)
        ? data.products.slice(0, 3).map((p: any) => ({
            id: String(p.id),
            title: String(p.title || 'Listing'),
            price: Number(p.price || 0),
          }))
        : []

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: replyText, products: recs },
      ])
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Could not connect right now. Open Tech Advisor to continue.',
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  if (!visible || !eligible) return null

  return (
    <div
      className={`fixed bottom-20 right-3.5 sm:bottom-6 sm:right-6 z-40 pointer-events-none flex flex-col items-end gap-2 transition-all duration-300 ${
        fadingOut
          ? 'opacity-0 translate-y-3 scale-90'
          : 'opacity-100 translate-y-0 scale-100'
      }`}
    >
      {/* Compact Helpful Popover */}
      {isOpen && (
        <div
          className="pointer-events-auto w-[290px] sm:w-[320px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-200"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {/* Header */}
          <div className="px-3.5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CuteBotAvatar size={26} />
              <div className="leading-tight">
                <p className="text-xs font-black">Tech Advisor</p>
                <p className="text-[10px] text-blue-100">Quick Abuja gadget helper</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleRemovePermanently}
                className="text-[10px] font-bold text-white/85 hover:text-white px-2 py-1 rounded-lg hover:bg-white/15 transition cursor-pointer"
                title="Remove helper"
              >
                Remove
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close popup"
                className="p-1 rounded-lg hover:bg-white/15 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-3 space-y-2.5 max-h-[260px] overflow-y-auto">
            {messages.length === 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Looking for a laptop, phone, or console? Ask by budget or tap a prompt:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => sendPrompt('Best laptop under 500k')}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-slate-700 dark:text-slate-200 hover:text-blue-600 transition cursor-pointer"
                  >
                    Laptop under ₦500k
                  </button>
                  <button
                    type="button"
                    onClick={() => sendPrompt('Best camera phone available')}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-slate-700 dark:text-slate-200 hover:text-blue-600 transition cursor-pointer"
                  >
                    Best camera phone
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`text-xs rounded-xl px-3 py-2 leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-blue-600 text-white ml-6'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 mr-3'
                    }`}
                  >
                    <p className="whitespace-pre-line">{m.content}</p>
                    {m.products && m.products.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {m.products.map((prod) => (
                          <Link
                            key={prod.id}
                            href={`/products/${prod.id}`}
                            onClick={() => setIsOpen(false)}
                            className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-[11px] font-bold text-slate-900 dark:text-white transition"
                          >
                            <span className="truncate">{prod.title}</span>
                            <span className="text-blue-600 dark:text-blue-400 shrink-0">
                              ₦{prod.price.toLocaleString()}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {loading && (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 px-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Checking live listings...</span>
                  </div>
                )}
              </div>
            )}

            {needsSignIn && (
              <Link
                href="/login?next=/assistant"
                onClick={() => setIsOpen(false)}
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <span>Sign in to Tech Advisor</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            )}
          </div>

          {/* Input + Full Assistant Link */}
          <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2 bg-slate-50/70 dark:bg-slate-950/60">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                sendPrompt(input)
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about phones, laptops..."
                className="flex-1 h-8.5 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send"
                className="w-8.5 h-8.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer transition"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>

            <Link
              href="/assistant"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
            >
              <span>Open full Tech Advisor</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      )}

      {/* Floating Cute Bot Button + Brief Bubble + Always-Accessible Remove X */}
      <div
        className={`pointer-events-auto relative flex items-center gap-2 ${
          isOpen ? '' : 'animate-benchbot-float'
        }`}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {showBubble && !isOpen && (
          <div className="px-3 py-1.5 rounded-xl bg-slate-900/95 dark:bg-slate-800 text-white text-[11px] font-bold shadow-lg border border-white/10 whitespace-nowrap animate-in fade-in slide-in-from-right-2 duration-200">
            Need help picking tech?
          </div>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowBubble(false)
              setIsOpen((prev) => !prev)
            }}
            aria-label="Open Tech Advisor helper"
            title="Need help choosing? Tap to ask Tech Advisor"
            className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-blue-600/30 border border-white/25 flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer"
          >
            <CuteBotAvatar size={34} />
          </button>

          {/* Always-accessible 1-tap Remove button */}
          <button
            type="button"
            onClick={handleRemovePermanently}
            aria-label="Remove AI helper"
            title="Remove helper"
            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-900/90 dark:bg-slate-700 hover:bg-red-600 text-white border border-white/25 flex items-center justify-center shadow-sm transition cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  )
}
