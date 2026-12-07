import type { NextRequest } from 'next/server';
import { usesPostgres } from '@/storage/database/backend';
import * as cloud from './cloud';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const backend = (usesPostgres() || process.env.RESOURCE_LIBRARY_STORAGE_DIR) ? await import('./nas') : cloud;
  return backend.GET(request);
}

export async function POST(request: NextRequest) {
  const backend = (usesPostgres() || process.env.RESOURCE_LIBRARY_STORAGE_DIR) ? await import('./nas') : cloud;
  return backend.POST(request);
}
