import { NextResponse } from 'next/server'

export async function POST() {
  return NextResponse.json(
    { error: 'Daily Rewards is not currently active.' },
    { status: 404 }
  )
}
