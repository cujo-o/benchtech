import { NextResponse } from 'next/server'
import { runMarketplaceLifecycleMaintenance } from '@/lib/cron/marketplaceLifecycle'

export const dynamic = 'force-dynamic'

/**
 * Dedicated automated lifecycle maintenance endpoint.
 * Protected by fail-closed CRON_SECRET Bearer auth.
 * Safe to invoke hourly or daily (strictly idempotent).
 */
export async function GET(request: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET
    const authHeader = request.headers.get('authorization')
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { error: 'Unauthorized cron invocation' },
        { status: 401 }
      )
    }

    const result = await runMarketplaceLifecycleMaintenance()
    return NextResponse.json({
      success: true,
      ...result,
    })
  } catch (err: unknown) {
    console.error('Marketplace lifecycle cron error:', err)
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Marketplace lifecycle maintenance failed',
      },
      { status: 500 }
    )
  }
}
