import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json(
    { error: 'Daily Rewards is not currently active.' },
    { status: 404 }
  )
}
