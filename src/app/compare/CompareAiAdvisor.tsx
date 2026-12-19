'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  MessageSquare,
  Send,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react'

interface CompareAiResult {
  answer: {
    summary: string
    recommendedProductTitle: string | null
    comparisonPoints: string[]
    missingDataWarnings: string[]
    followUpQuestion: string | null
  }
  usedSpecsByProduct: Array<{
    id: string
    title: string
    price: number
    condition: string
    specs: Record<string, string>
    missingSpecs: string[]
  }>
  disclaimer: string
}

const QUICK_SCENARIOS = [
  'Which is better for programming and multitasking?',
  'Which gives better value for money?',
  'Which is better for gaming or graphics work?',
  'Which is better for university / everyday portability?',
  'What key specs are missing from these listings?',
]

export function CompareAiAdvisor({ productIds }: { productIds: string[] }) {
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<CompareAiResult | null>(null)
  const [showUsedSpecs, setShowUsedSpecs] = useState(false)

  if (productIds.length < 2) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2.5">
        <Info className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          Add at least one more device to ask plain-language comparison questions based on their seller-reported specifications.
        </span>
      </div>
    )
  }

  async function askQuestion(customText?: string) {
    const q = (customText ?? question).trim()
    if (!q || loading) return
    setQuestion(q)
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/compare/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productIds, question: q }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setError(data.error || 'Unable to compare these items right now.')
      } else {
        setResult(data)
        setShowUsedSpecs(false)
      }
    } catch {
      setError('Network error while analyzing compared listings.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              Ask About These Compared Devices
            </h2>
            <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
              Spec-Grounded Q&amp;A
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Ask which device fits your exact workload or budget. Answers rely strictly on seller-reported specifications above and disclose missing data.
          </p>
        </div>
      </div>

      {/* Quick Scenario Chips */}
      <div className="flex flex-wrap gap-2">
        {QUICK_SCENARIOS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => askQuestion(prompt)}
            className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Custom Question Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          askQuestion()
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask e.g. Which laptop handles Android Studio better, or which has stronger battery info?"
          className="flex-1 h-11 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-base sm:text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <Button
          type="submit"
          disabled={loading || question.trim().length < 3}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl h-11 px-5 gap-1.5 cursor-pointer shrink-0"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Analyzing Specs...</span>
            </>
          ) : (
            <>
              <Send className="w-3.5 h-3.5" />
              <span>Ask Question</span>
            </>
          )}
        </Button>
      </form>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {result && (
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4 text-xs">
          {/* Summary & Optional Recommended Match */}
          <div className="space-y-2">
            {result.answer.recommendedProductTitle && (
              <Badge className="bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-black">
                Closer Fit for Your Question: {result.answer.recommendedProductTitle}
              </Badge>
            )}
            <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed font-medium">
              {result.answer.summary}
            </p>
          </div>

          {/* Fact-Backed Comparison Points */}
          {result.answer.comparisonPoints.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Supporting Facts From Compared Listings
              </p>
              <ul className="space-y-1.5">
                {result.answer.comparisonPoints.map((pt, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-slate-700 dark:text-slate-200 leading-relaxed"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Missing Data Disclosure */}
          {result.answer.missingDataWarnings.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-1.5 text-amber-900 dark:text-amber-200">
              <p className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Missing / Unverified Specifications</span>
              </p>
              <ul className="list-disc pl-4 space-y-1 text-[11px]">
                {result.answer.missingDataWarnings.map((warn, i) => (
                  <li key={i}>{warn}</li>
                ))}
              </ul>
            </div>
          )}

          {result.answer.followUpQuestion && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
              Follow-up to narrow this down: {result.answer.followUpQuestion}
            </p>
          )}

          {/* Expandable Specs Used Transparency Drawer */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] text-slate-400">{result.disclaimer}</span>
              <button
                type="button"
                onClick={() => setShowUsedSpecs((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                <span>
                  {showUsedSpecs
                    ? 'Hide Specifications Used'
                    : 'View Specifications Used'}
                </span>
                {showUsedSpecs ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {showUsedSpecs && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {result.usedSpecsByProduct.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px]"
                  >
                    <p className="font-black text-slate-900 dark:text-white">
                      {p.title} &bull; ₦{p.price.toLocaleString()}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(p.specs).length > 0 ? (
                        Object.entries(p.specs).map(([k, v]) => (
                          <span
                            key={k}
                            className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                          >
                            {k.replace(/_/g, ' ')}: <strong>{v}</strong>
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400">No structured specs recorded.</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
