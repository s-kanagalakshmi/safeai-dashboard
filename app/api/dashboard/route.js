import { NextResponse } from 'next/server';
import { getDashboardData } from '@/lib/metrics';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    return NextResponse.json(getDashboardData({
      selectedService: params.get('service') || 'all',
      dateFrom: params.get('dateFrom') || '',
      dateTo: params.get('dateTo') || '',
      search: params.get('search') || '',
    }));
  } catch (error) {
    console.error('Dashboard API error:', error);
    return NextResponse.json({ error: error.statusCode === 400 ? error.message : 'Unable to process usage data.' }, { status: error.statusCode || 500 });
  }
}
