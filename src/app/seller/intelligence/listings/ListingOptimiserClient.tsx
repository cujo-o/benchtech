'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  applyApprovedListingOptimisationAction,
  applyBulkListingOptimisationAction,
  createListingAbTestAction,
  resolveListingAbTestAction,
  type SellerProductRecord,
  type ListingQualityAssessment,
  type FunnelDiagnosis,
  type ListingAbTest,
} from '../actions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  CheckSquare,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  FlaskConical,
  ExternalLink,
  Layers,
  Activity,
  Lock,
} from 'lucide-react'

interface Props {
  products: SellerProductRecord[]
  qualityByProduct: Record<string, ListingQualityAssessment>
  funnelByProduct: Record<string, FunnelDiagnosis>
  abTests: ListingAbTest[]
  isProMax: boolean
  initialProductId?: string
}

interface ImageAuditItem {
  url: string
  width: number
  height: number
  status: 'good' | 'low_res' | 'unusual_aspect' | 'failed'
  note: string
}

export function ListingOptimiserClient({
  products,
  qualityByProduct,
  funnelByProduct,
  abTests,
  isProMax,
  initialProductId,
}: Props) {
  const router = useRouter()
  const [selectedId, setSelectedId] = useState(
    initialProductId && products.some((p) => p.id === initialProductId)
      ? initialProductId
      : products[0]?.id || ''
  )

  const selectedProduct = products.find((p) => p.id === selectedId) || null
  const quality = selectedId ? qualityByProduct[selectedId] : null
  const funnel = selectedId ? funnelByProduct[selectedId] : null

  const [draftTitle, setDraftTitle] = useState(quality?.suggestedTitle || '')
  const [draftDesc, setDraftDesc] = useState(quality?.suggestedDescription || '')
  const [savingEdit, setSavingEdit] = useState(false)
  const [editFeedback, setEditFeedback] = useState<string | null>(null)

  // Real client-side Image Dimension & Quality Inspector (Spec §4 Upgrade 1)
  const [imageAudits, setImageAudits] = useState<ImageAuditItem[]>([])

  // Bulk Optimisation Selection
  const [bulkSelectedIds, setBulkSelectedIds] = useState<string[]>([])
  const [runningBulk, setRunningBulk] = useState(false)
  const [bulkMessage, setBulkMessage] = useState<string | null>(null)

  // Traffic-Gated A/B Test Form
  const [abVariantB, setAbVariantB] = useState('')
  const [creatingAb, setCreatingAb] = useState(false)
  const [abFeedback, setAbFeedback] = useState<string | null>(null)

  function handleSelectProduct(nextId: string) {
    setSelectedId(nextId)
    const q = qualityByProduct[nextId]
    setDraftTitle(q?.suggestedTitle || '')
    setDraftDesc(q?.suggestedDescription || '')
    setEditFeedback(null)
    setAbVariantB('')
  }

  useEffect(() => {
    const urls = Array.isArray(selectedProduct?.images)
      ? selectedProduct.images.filter(Boolean)
      : []
    if (urls.length === 0) {
      setImageAudits([])
      return
    }
    let cancelled = false
    Promise.all(
      urls.slice(0, 6).map(
        (url) =>
          new Promise<ImageAuditItem>((resolve) => {
            const img = new window.Image()
            img.onload = () => {
              const w = img.naturalWidth
              const h = img.naturalHeight
              const ratio = w / Math.max(1, h)
              if (w < 600 || h < 450) {
                resolve({
                  url,
                  width: w,
                  height: h,
                  status: 'low_res',
                  note: `Low resolution (${w}×${h}px). Recommend ≥ 800px for crisp zoom.`,
                })
              } else if (ratio > 2.4 || ratio < 0.45) {
                resolve({
                  url,
                  width: w,
                  height: h,
                  status: 'unusual_aspect',
                  note: `Unusual crop (${w}×${h}px). Standard 4:3 or 1:1 frames display best.`,
                })
              } else {
                resolve({
                  url,
                  width: w,
                  height: h,
                  status: 'good',
                  note: `Clear resolution (${w}×${h}px).`,
                })
              }
            }
            img.onerror = () => {
              resolve({
                url,
                width: 0,
                height: 0,
                status: 'failed',
                note: 'Image failed to load — replace broken URL.',
              })
            }
            img.src = url
          })
      )
    ).then((results) => {
      if (!cancelled) setImageAudits(results)
    })
    return () => {
      cancelled = true
    }
  }, [selectedProduct?.id, selectedProduct?.images])

  const bulkCandidates = products.filter(
    (p) => qualityByProduct[p.id]?.hasImprovement
  )

  async function handleApproveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedProduct) return
    setSavingEdit(true)
    setEditFeedback(null)
    const res = await applyApprovedListingOptimisationAction({
      productId: selectedProduct.id,
      title: draftTitle,
      description: draftDesc,
    })
    setSavingEdit(false)
    if (res.error) {
      setEditFeedback(`Error: ${res.error}`)
      return
    }
    setEditFeedback('Approved listing update published and logged in revision audit.')
    router.refresh()
  }

  async function handleBulkApprove() {
    if (bulkSelectedIds.length === 0) return
    setRunningBulk(true)
    setBulkMessage(null)
    const payload = bulkSelectedIds
      .map((id) => {
        const q = qualityByProduct[id]
        if (!q) return null
        return {
          productId: id,
          title: q.suggestedTitle,
          description: q.suggestedDescription,
        }
      })
      .filter(Boolean) as Array<{ productId: string; title: string; description: string }>

    const res = await applyBulkListingOptimisationAction(payload)
    setRunningBulk(false)
    if (res.error) {
      setBulkMessage(`Error: ${res.error}`)
      return
    }
    setBulkMessage(`Published ${res.updatedCount || 0} seller-approved listing update(s).`)
    setBulkSelectedIds([])
    router.refresh()
  }

  async function handleCreateAbTest(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedProduct || !abVariantB.trim()) return
    setCreatingAb(true)
    setAbFeedback(null)
    const res = await createListingAbTestAction({
      productId: selectedProduct.id,
      variableType: 'title',
      variantB: abVariantB.trim(),
    })
    setCreatingAb(false)
    if (res.error) {
      setAbFeedback(`Error: ${res.error}`)
      return
    }
    setAbVariantB('')
    setAbFeedback('Controlled single-variable Title A/B experiment created.')
    router.refresh()
  }

  if (products.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center text-xs text-slate-400">
        Publish a product listing first to audit completeness, images, and conversion funnel performance.
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Listing Picker */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase text-slate-400 block">
            Select Listing to Optimise
          </span>
          <p className="text-xs text-slate-500">
            Category-specific rules applied automatically. Never invents unverified specs.
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => handleSelectProduct(e.target.value)}
          className="h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold min-w-[240px] max-w-full"
        >
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              [{qualityByProduct[p.id]?.score || 0}/100] {p.title}
            </option>
          ))}
        </select>
      </div>

      {selectedProduct && quality && funnel && (
        <>
          {/* 1. Category-Specific Completeness Checker + Image Quality Assistant */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Completeness Checker (7 cols) */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-purple-600" />
                    <h2 className="font-black text-sm">
                      Category Completeness Checker ({quality.categoryGroup})
                    </h2>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Checked strictly against {quality.categoryGroup} requirements.
                  </p>
                </div>
                <div className="text-right">
                  <span
                    className={`text-2xl font-black ${
                      quality.score >= 80
                        ? 'text-emerald-600'
                        : quality.score >= 60
                        ? 'text-amber-600'
                        : 'text-red-600'
                    }`}
                  >
                    {quality.score}
                  </span>
                  <span className="text-xs text-slate-400">/100</span>
                </div>
              </div>

              {quality.issues.length > 0 ? (
                <div className="space-y-2">
                  {quality.issues.map((issue) => (
                    <div
                      key={issue.field}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge
                            className={`text-[9px] font-black uppercase ${
                              issue.severity === 'critical'
                                ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                                : issue.severity === 'high'
                                ? 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                            }`}
                          >
                            {issue.severity}
                          </Badge>
                          <span className="font-bold text-slate-900 dark:text-white">
                            Missing / Weak: {issue.field}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">{issue.reason}</p>
                      </div>
                      <Link
                        href={`/seller/listings/${selectedProduct.id}/edit`}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                      >
                        <span>Fix in Listing</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>All core category attributes are populated on this listing.</span>
                </div>
              )}

              {quality.presentFields.length > 0 && (
                <div className="pt-2 flex flex-wrap gap-1.5">
                  {quality.presentFields.map((f) => (
                    <Badge
                      key={f}
                      className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px]"
                    >
                      ✓ {f}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            {/* Product Image Quality Assistant (5 cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <Camera className="w-4 h-4 text-blue-600" />
                <div>
                  <h2 className="font-black text-sm">Product Image Quality Assistant</h2>
                  <p className="text-[11px] text-slate-400">
                    Checks resolution, framing, duplicates, and useful angles. Never claims authenticity from photos.
                  </p>
                </div>
              </div>

              {imageAudits.length > 0 ? (
                <div className="space-y-2">
                  {imageAudits.map((img, i) => (
                    <div
                      key={`${img.url}-${i}`}
                      className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.url}
                        alt={`Listing photo ${i + 1}`}
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <Badge
                          className={`text-[9px] font-bold uppercase ${
                            img.status === 'good'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {img.status.replace('_', ' ')}
                        </Badge>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          {img.note}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-amber-700 dark:text-amber-300 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> No photos uploaded yet.
                </p>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-black uppercase text-slate-400 block mb-1.5">
                  Recommended Angles for {quality.categoryGroup}
                </span>
                <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {quality.recommendedAngles.map((angle) => (
                    <li key={angle}>{angle}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* 2. Conversion Funnel Diagnosis (Observed Facts vs Possible Areas to Investigate) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                <h2 className="font-black text-sm">Conversion Funnel Diagnosis</h2>
              </div>
              <Badge className="text-[10px] font-bold capitalize bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                Signal Confidence: {funnel.confidence}
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <span className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400 block">
                  Observed Facts (Measured Marketplace Signals)
                </span>
                <div className="grid grid-cols-5 gap-2 text-center pt-1">
                  <div>
                    <p className="font-black text-sm">{funnel.observedFacts.impressions}</p>
                    <span className="text-[10px] text-slate-400">Impr.</span>
                  </div>
                  <div>
                    <p className="font-black text-sm">{funnel.observedFacts.clicks}</p>
                    <span className="text-[10px] text-slate-400">Clicks</span>
                  </div>
                  <div>
                    <p className="font-black text-sm">{funnel.observedFacts.views}</p>
                    <span className="text-[10px] text-slate-400">Views</span>
                  </div>
                  <div>
                    <p className="font-black text-sm">{funnel.observedFacts.enquiries}</p>
                    <span className="text-[10px] text-slate-400">Enq.</span>
                  </div>
                  <div>
                    <p className="font-black text-sm">{funnel.observedFacts.orders}</p>
                    <span className="text-[10px] text-slate-400">Orders</span>
                  </div>
                </div>
                <p className="font-bold text-slate-800 dark:text-slate-200 pt-1">
                  Pattern: {funnel.patternLabel}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <span className="text-[10px] font-black uppercase text-purple-600 dark:text-purple-400 block">
                  Possible Areas to Investigate (Hypotheses — Not Guaranteed Causes)
                </span>
                <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {funnel.possibleInvestigations.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* 3. Seller-Approved Listing Improvement + Controlled A/B Testing */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Single Listing Review & Approve (7 cols) */}
            <form
              onSubmit={handleApproveEdit}
              className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs"
            >
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="font-black text-sm">
                  Seller-Approved Structured Title &amp; Description
                </h2>
                <p className="text-[11px] text-slate-400">
                  Built strictly from your verified listing attributes. Edit freely and click Approve &amp; Publish — changes are never published automatically.
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Proposed Structured Title
                </label>
                <input
                  type="text"
                  required
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Proposed Structured Description
                </label>
                <textarea
                  rows={5}
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                />
              </div>

              {editFeedback && (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {editFeedback}
                </p>
              )}

              <Button
                type="submit"
                disabled={savingEdit}
                className="bg-blue-600 hover:bg-blue-700 text-white h-10 px-5 rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
              >
                {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Approve &amp; Publish Listing Update</span>
              </Button>
            </form>

            {/* Traffic-Gated A/B Testing (5 cols — Pro Max Exclusive) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-purple-600" />
                  <div>
                    <h2 className="font-black text-sm">Controlled Title A/B Testing</h2>
                    <p className="text-[11px] text-slate-400">
                      Single-variable test with traffic guardrail (requires ≥ 30 views for reliable interpretation).
                    </p>
                  </div>
                </div>
                <Badge className="bg-purple-600 text-white text-[9px] font-black uppercase shrink-0">
                  Pro Max
                </Badge>
              </div>

              {!isProMax ? (
                <div className="p-5 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/80 dark:border-purple-900/60 space-y-3 text-center">
                  <Lock className="w-5 h-5 text-purple-600 dark:text-purple-400 mx-auto" />
                  <p className="font-black text-xs text-slate-900 dark:text-white">
                    Controlled A/B Testing is exclusive to Seller Pro Max
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Run controlled headline experiments with traffic guardrails and batch-approve listing optimisations across your store.
                  </p>
                  <Link href="/seller/subscription" className="inline-block">
                    <Button size="sm" className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl h-9 px-4 cursor-pointer">
                      Upgrade to Pro Max &rarr;
                    </Button>
                  </Link>
                </div>
              ) : (
                <>
                  {Number(selectedProduct.views_count || 0) < 30 && (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-300">
                      Traffic guardrail notice: This listing currently has{' '}
                      <strong>{selectedProduct.views_count || 0}</strong> view(s). You can log a variant now, but avoid declaring a winner until at least 30+ views per variant are recorded.
                    </div>
                  )}

                  <form onSubmit={handleCreateAbTest} className="space-y-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Variant A (Current Control)
                      </span>
                      <p className="font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                        {selectedProduct.title}
                      </p>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Variant B (Alternative Title)
                      </label>
                      <input
                        type="text"
                        required
                        value={abVariantB}
                        onChange={(e) => setAbVariantB(e.target.value)}
                        placeholder="Test a clearer spec-first title..."
                        className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    {abFeedback && (
                      <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {abFeedback}
                      </p>
                    )}
                    <Button
                      type="submit"
                      disabled={creatingAb}
                      className="w-full h-10 bg-slate-950 dark:bg-purple-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      {creatingAb ? 'Creating...' : 'Start Controlled A/B Test'}
                    </Button>
                  </form>

                  {abTests.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {abTests.slice(0, 4).map((t) => (
                        <div
                          key={t.id}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold truncate">{t.productTitle}</span>
                            <Badge className="text-[9px] uppercase">{t.status}</Badge>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            <strong>B:</strong> {t.variantB}
                          </p>
                          {t.status === 'running' && (
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                size="xs"
                                onClick={async () => {
                                  await resolveListingAbTestAction(t.id, 'approved_b')
                                  router.refresh()
                                }}
                                className="bg-emerald-600 text-white text-[10px] rounded-lg cursor-pointer"
                              >
                                Adopt Variant B
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                onClick={async () => {
                                  await resolveListingAbTestAction(t.id, 'kept_a')
                                  router.refresh()
                                }}
                                className="text-[10px] rounded-lg cursor-pointer"
                              >
                                Keep A
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* 4. Bulk Optimisation Preview & Batch Approval (Pro Max Exclusive) */}
          {bulkCandidates.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-purple-600" />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-black text-sm">
                        Bulk Listing Optimisation ({bulkCandidates.length} eligible)
                      </h2>
                      <Badge className="bg-purple-600 text-white text-[9px] font-black uppercase">
                        Pro Max
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Review proposed structured titles before approving in batch. Previous content is preserved in the audit log.
                    </p>
                  </div>
                </div>
                {isProMax ? (
                  <Button
                    type="button"
                    disabled={runningBulk || bulkSelectedIds.length === 0}
                    onClick={handleBulkApprove}
                    className="bg-blue-600 hover:bg-blue-700 text-white h-9 px-4 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    {runningBulk
                      ? 'Publishing...'
                      : `Approve Selected (${bulkSelectedIds.length})`}
                  </Button>
                ) : (
                  <Link href="/seller/subscription">
                    <Button
                      size="sm"
                      className="bg-purple-600 hover:bg-purple-700 text-white h-9 px-4 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Unlock with Pro Max &rarr;
                    </Button>
                  </Link>
                )}
              </div>

              {isProMax && bulkMessage && (
                <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  {bulkMessage}
                </p>
              )}

              {isProMax && (
                <div className="space-y-2">
                  {bulkCandidates.slice(0, 10).map((p) => {
                    const q = qualityByProduct[p.id]
                    const checked = bulkSelectedIds.includes(p.id)
                    return (
                      <label
                        key={p.id}
                        className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setBulkSelectedIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== p.id)
                                : [...prev, p.id]
                            )
                          }
                          className="mt-1"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-slate-500 line-through truncate">
                            Current: {p.title}
                          </p>
                          <p className="font-bold text-slate-900 dark:text-white">
                            Proposed: {q.suggestedTitle}
                          </p>
                        </div>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
