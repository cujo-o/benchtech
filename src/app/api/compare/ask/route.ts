import { NextResponse } from 'next/server'
import { getAdminDb, stripSensitiveSpecs } from '@/lib/supabase/admin'
import { formatSpecLabel } from '@/lib/specs/categorySpecs'

interface StructuredCompareAnswer {
  summary: string
  recommendedProductTitle: string | null
  comparisonPoints: string[]
  missingDataWarnings: string[]
  followUpQuestion: string | null
}

const KEY_CHECK_FIELDS_BY_CATEGORY: Record<string, string[]> = {
  laptops: ['processor', 'ram', 'storage', 'gpu', 'display', 'screen_size', 'battery_health'],
  phones: ['storage', 'ram', 'battery_health', 'lock_status', 'sim_status', 'camera'],
  networking: ['device_type', 'network_standard', 'ports', 'coverage_bands', 'throughput'],
  gaming: ['storage', 'edition', 'controllers', 'max_resolution'],
  monitors: ['screen_size', 'resolution', 'refresh_rate', 'panel_type', 'ports'],
}

function buildDeterministicFallback(
  products: Array<{
    id: string
    title: string
    price: number
    condition: string
    category: string
    specs: Record<string, string>
    missingKeys: string[]
  }>,
  question: string
): StructuredCompareAnswer {
  const sortedByPrice = [...products].sort((a, b) => a.price - b.price)
  const cheapest = sortedByPrice[0]
  const priciest = sortedByPrice[sortedByPrice.length - 1]
  const priceGap = Math.max(0, priciest.price - cheapest.price)

  const comparisonPoints = products.map((p) => {
    const specPreview = Object.entries(p.specs)
      .slice(0, 4)
      .map(([k, v]) => `${formatSpecLabel(k)}: ${v}`)
      .join(' • ')
    return `${p.title} (₦${p.price.toLocaleString()}, ${p.condition.replace(/_/g, ' ')}): ${
      specPreview || 'No detailed technical specifications listed by seller.'
    }`
  })

  const missingDataWarnings: string[] = []
  for (const p of products) {
    if (p.missingKeys.length > 0) {
      missingDataWarnings.push(
        `${p.title} does not list: ${p.missingKeys.map(formatSpecLabel).join(', ')}.`
      )
    }
  }

  return {
    summary:
      priceGap > 0
        ? `Based strictly on seller-reported specifications for "${question}", ${cheapest.title} is the lower-priced option by ₦${priceGap.toLocaleString()} compared to ${priciest.title}. Review the exact recorded specs and missing-field warnings below before deciding — no single device is universally better without checking any unlisted specs.`
        : `Both compared items are listed at the same price (₦${cheapest.price.toLocaleString()}). Compare their seller-reported condition and technical specs below, and ask the seller directly about any unlisted details.`,
    recommendedProductTitle: null,
    comparisonPoints,
    missingDataWarnings,
    followUpQuestion:
      'Are you prioritizing lower price, battery longevity, or specific workload performance?',
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      productIds?: unknown
      question?: unknown
    }

    const productIds = Array.isArray(body.productIds)
      ? Array.from(
          new Set(
            body.productIds
              .map((id) => String(id || '').trim())
              .filter(Boolean)
          )
        ).slice(0, 4)
      : []

    const question = String(body.question || '').trim().slice(0, 400)

    if (productIds.length < 2) {
      return NextResponse.json(
        { error: 'Please select at least 2 products to compare.' },
        { status: 400 }
      )
    }

    if (question.length < 3) {
      return NextResponse.json(
        { error: 'Please enter a comparison question (e.g. "Which is better for coding?").' },
        { status: 400 }
      )
    }

    const adminDb = getAdminDb()
    const { data: rows, error } = await adminDb
      .from('products')
      .select('id, title, brand, model, category, condition, price, location, specs')
      .in('id', productIds)
      .eq('status', 'published')

    if (error || !rows || rows.length < 2) {
      return NextResponse.json(
        { error: 'Could not load enough active listings for comparison.' },
        { status: 404 }
      )
    }

    const INTERNAL_KEYS = new Set([
      'stock_quantity',
      'spec_source',
      'ownership_declared',
      'original_price',
      'promo_expires_at',
      'promo_note',
      'last_stock_change_at',
      'last_stock_change_source',
      'description',
    ])

    // Collect union of all specs across compared items + category key specs
    const unionKeys = new Set<string>()
    const cleanedRows = rows.map((row) => {
      const safeSpecs = stripSensitiveSpecs(
        (row.specs || {}) as Record<string, unknown>
      )
      const publicSpecs: Record<string, string> = {}
      for (const [k, v] of Object.entries(safeSpecs)) {
        if (
          !INTERNAL_KEYS.has(k.toLowerCase()) &&
          v !== null &&
          v !== undefined &&
          String(v).trim() !== ''
        ) {
          publicSpecs[k] = String(v).trim()
          unionKeys.add(k)
        }
      }
      return {
        id: String(row.id),
        title: String(row.title),
        brand: String(row.brand || ''),
        model: String(row.model || ''),
        category: String(row.category || 'hardware').toLowerCase(),
        condition: String(row.condition || 'used'),
        price: Number(row.price || 0),
        location: String(row.location || 'Abuja'),
        description: String(safeSpecs.description || ''),
        specs: publicSpecs,
      }
    })

    const productsWithMissing = cleanedRows.map((p) => {
      const expectedForCat = KEY_CHECK_FIELDS_BY_CATEGORY[p.category] || []
      const keysToCheck = Array.from(new Set([...unionKeys, ...expectedForCat]))
      const missingKeys = keysToCheck.filter((k) => {
        if (k === 'display' && p.specs.screen_size) return false
        if (k === 'screen_size' && p.specs.display) return false
        if (k === 'lock_status' && p.specs.sim_status) return false
        if (k === 'sim_status' && p.specs.lock_status) return false
        return !p.specs[k]
      })
      return { ...p, missingKeys }
    })

    const usedSpecsByProduct = productsWithMissing.map((p) => ({
      id: p.id,
      title: p.title,
      price: p.price,
      condition: p.condition,
      specs: p.specs,
      missingSpecs: p.missingKeys.map(formatSpecLabel),
    }))

    const geminiKey = (process.env.GEMINI_API_KEY || '').trim()
    let answer: StructuredCompareAnswer | null = null

    if (geminiKey) {
      try {
        const prompt = `You are a strictly factual hardware comparison assistant on BenchTech Abuja.
Buyer question: "${question}"

Authoritative seller-reported product records from BenchTech database (ONLY source of listing truth):
${JSON.stringify(
  productsWithMissing.map((p) => ({
    title: p.title,
    brand: p.brand,
    model: p.model,
    category: p.category,
    condition: p.condition,
    price_ngn: p.price,
    location: p.location,
    seller_reported_specs: p.specs,
    missing_not_provided_specs: p.missingKeys.map(formatSpecLabel),
    condition_notes: p.description.slice(0, 300),
  })),
  null,
  2
)}

STRICT RULES:
1. NEVER invent, guess, or assume any specification, benchmark, battery runtime, or compatibility claim that is not present in "seller_reported_specs" or "condition_notes".
2. If the buyer asks about a spec that is missing for one or more products, explicitly state it is "not provided by the seller" in BOTH "summary" and "missingDataWarnings".
3. Clearly distinguish seller-reported listing facts from general hardware guidance (and never claim BenchTech physically inspected the specs).
4. Do NOT declare a universal winner if the choice depends on budget, condition, or missing specs — set "recommendedProductTitle" to null in that case.
5. Keep "comparisonPoints" concise (3-5 bullet points), citing exact product names and exact values from the records.
6. Only include a concise "followUpQuestion" if clarifying buyer needs would genuinely help; otherwise set it to null.

Respond strictly with valid JSON matching this schema:
{
  "summary": "string (2-4 concise sentences)",
  "recommendedProductTitle": "string | null",
  "comparisonPoints": ["string"],
  "missingDataWarnings": ["string"],
  "followUpQuestion": "string | null"
}`

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.2,
              },
            }),
          }
        )

        if (res.ok) {
          const data = await res.json()
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text
          if (rawText) {
            const parsed = JSON.parse(rawText) as Partial<StructuredCompareAnswer>
            if (typeof parsed.summary === 'string' && parsed.summary.trim()) {
              answer = {
                summary: parsed.summary.trim(),
                recommendedProductTitle:
                  typeof parsed.recommendedProductTitle === 'string' &&
                  parsed.recommendedProductTitle.trim()
                    ? parsed.recommendedProductTitle.trim()
                    : null,
                comparisonPoints: Array.isArray(parsed.comparisonPoints)
                  ? parsed.comparisonPoints.map(String).slice(0, 6)
                  : [],
                missingDataWarnings: Array.isArray(parsed.missingDataWarnings)
                  ? parsed.missingDataWarnings.map(String).slice(0, 6)
                  : [],
                followUpQuestion:
                  typeof parsed.followUpQuestion === 'string' &&
                  parsed.followUpQuestion.trim()
                    ? parsed.followUpQuestion.trim()
                    : null,
              }
            }
          }
        }
      } catch {
        answer = null
      }
    }

    if (!answer) {
      answer = buildDeterministicFallback(productsWithMissing, question)
    }

    return NextResponse.json({
      ok: true,
      answer,
      usedSpecsByProduct,
      disclaimer:
        'Comparison is based strictly on seller-reported specifications. Missing fields are not assumed or verified by BenchTech.',
    })
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to analyze compared products right now.',
      },
      { status: 500 }
    )
  }
}
