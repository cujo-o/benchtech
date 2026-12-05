import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { stripSensitiveSpecs } from '@/lib/supabase/admin'

interface ChatMessageInput {
  role?: string
  content?: string
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json(
        { message: 'Please sign in to use Tech Advisor.' },
        { status: 401 }
      )
    }

    const body = (await request.json().catch(() => ({}))) as {
      messages?: ChatMessageInput[]
    }
    const messages = Array.isArray(body.messages) ? body.messages : []

    // Fetch live active inventory with safe public specs only (never serials/ownership docs)
    const { data: rawInventory } = await supabase
      .from('products')
      .select('id, title, brand, category, price, condition, specs, images, location')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(30)

    const inventory = (rawInventory || []).map((p) => ({
      id: p.id,
      title: p.title,
      brand: p.brand,
      category: p.category,
      price: Number(p.price || 0),
      condition: p.condition,
      location: p.location,
      images: p.images,
      specs: stripSensitiveSpecs(p.specs as Record<string, unknown> | null),
    }))

    // Sanitize conversation history
    const filteredMessages = messages
      .filter(
        (m): m is { role: string; content: string } =>
          typeof m.content === 'string' &&
          m.content.trim().length > 0 &&
          !m.content.startsWith('⚠️')
      )
      .slice(-10)

    while (filteredMessages.length > 0 && filteredMessages[0].role !== 'user') {
      filteredMessages.shift()
    }

    if (filteredMessages.length === 0) {
      return NextResponse.json({
        reply:
          'Tell me what device you need, your workflow, and your budget in Naira, and I will match live Abuja listings.',
        products: [],
      })
    }

    const latestPrompt = filteredMessages[filteredMessages.length - 1].content
    const apiKey = process.env.GEMINI_API_KEY

    if (apiKey) {
      const systemPrompt = `You are BenchTech Tech Advisor in Abuja, Nigeria.
Help buyers compare real gadgets, explain specifications in plain English, and match live Abuja listings to their budget.

Live Abuja Inventory:
${JSON.stringify(
  inventory.map((i) => ({
    id: i.id,
    title: i.title,
    brand: i.brand,
    category: i.category,
    price: i.price,
    condition: i.condition,
    location: i.location,
    specs: i.specs,
  }))
)}

Rules:
1. Only recommend products from the Live Abuja Inventory above. Never invent listings, prices, stock, warranty, or specifications.
2. Be direct, practical, and honest about trade-offs (RAM, storage, battery health, local Abuja inspection at Banex/Wuse 2).
3. Do not use hype, filler, or emojis.
4. Return a valid JSON object:
{
  "message": "Clear answer in concise plain text or bullet points",
  "recommendedProductIds": ["id1"]
}`

      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = []
      for (const msg of filteredMessages) {
        const role: 'user' | 'model' = msg.role === 'user' ? 'user' : 'model'
        const last = contents[contents.length - 1]
        if (last && last.role === role) {
          last.parts[0].text += `\n${msg.content}`
        } else {
          contents.push({ role, parts: [{ text: msg.content }] })
        }
      }

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: systemPrompt }] },
              contents,
              generationConfig: {
                temperature: 0.4,
                responseMimeType: 'application/json',
              },
            }),
          }
        )

        if (response.ok) {
          const geminiData = await response.json()
          const rawText: string | undefined =
            geminiData.candidates?.[0]?.content?.parts?.[0]?.text

          if (rawText) {
            let parsed: { message?: string; recommendedProductIds?: string[] } = {
              message: rawText,
              recommendedProductIds: [],
            }
            try {
              const cleanJson = rawText
                .replace(/```json/gi, '')
                .replace(/```/g, '')
                .trim()
              parsed = JSON.parse(cleanJson)
            } catch {}

            const recIds = Array.isArray(parsed.recommendedProductIds)
              ? parsed.recommendedProductIds
              : []
            const recommendedProducts = inventory.filter((p) =>
              recIds.includes(p.id)
            )

            return NextResponse.json({
              reply: parsed.message || rawText,
              products: recommendedProducts,
            })
          }
        }
      } catch {
        // Fall through to deterministic catalog matcher
      }
    }

    // Deterministic fallback matcher (ensures advisor remains useful even during LLM outage)
    const lower = latestPrompt.toLowerCase()
    const budgetMatch = lower.replace(/,/g, '').match(/(\d{5,8})/)
    const parsedBudget = budgetMatch ? Number(budgetMatch[1]) : null
    const tokens = lower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3)

    const matched = inventory
      .map((item) => {
        const hay = `${item.title} ${item.brand || ''} ${item.category || ''} ${JSON.stringify(item.specs)}`.toLowerCase()
        let score = tokens.reduce((acc, t) => (hay.includes(t) ? acc + 10 : acc), 0)
        if (parsedBudget && item.price <= parsedBudget) score += 15
        return { item, score }
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((x) => x.item)

    const fallbackReply =
      matched.length > 0
        ? `Here are ${matched.length} live Abuja listings matching your request${
            parsedBudget ? ` within ₦${parsedBudget.toLocaleString()}` : ''
          }. Review the verified specs below or open Build My Setup for a guided side-by-side comparison.`
        : 'I could not find an exact live inventory match for those terms right now. Try adjusting your budget or use Build My Setup to filter live Abuja listings step by step.'

    return NextResponse.json({
      reply: fallbackReply,
      products: matched,
    })
  } catch {
    return NextResponse.json(
      { message: 'Tech Advisor is temporarily unavailable. Please try again.' },
      { status: 500 }
    )
  }
}
