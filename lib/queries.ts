// Server-side only — never import in client components.
// All queries use the service role key via createServerClient().

import { createServerClient } from './supabase';
import { cityToSlug } from './states';
import type { Facility, StateStats, CityStats } from './types';

// Supabase PostgREST default limit is 1,000. Paginate for larger result sets.
const PAGE_SIZE = 1000;

/**
 * Outage protection. Queries that decide whether a page exists (or what a
 * cached page lists) must THROW on a database error instead of returning
 * empty data. With ISR, a thrown error keeps serving the last good cached
 * page, while an empty result would be cached as "0 facilities" or a 404
 * for hours or days (this happened when the Supabase project was paused in
 * December 2026).
 */
function dbError(fn: string, error: { message: string }): Error {
  console.error(`${fn} error:`, error.message);
  return new Error(`${fn} failed: ${error.message}`);
}

export async function getFacilitiesByState(stateCode: string): Promise<Facility[]> {
  const supabase = createServerClient();
  const allData: Facility[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('facilities')
      .select('*')
      .eq('state', stateCode.toUpperCase())
      .eq('facility_status', 'active')
      .order('city', { ascending: true })
      .order('facility_name', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw dbError('getFacilitiesByState', error);
    if (!data || data.length === 0) break;
    allData.push(...(data as Facility[]));
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return allData;
}

export async function getFacilitiesByCity(
  stateCode: string,
  city: string
): Promise<Facility[]> {
  const supabase = createServerClient();
  // Replace spaces with single-char wildcard so "Kailua Kona" matches "KAILUA-KONA"
  const cityPattern = city.replace(/\s/g, '_');
  const { data, error } = await supabase
    .from('facilities')
    .select('*')
    .eq('state', stateCode.toUpperCase())
    .ilike('city', cityPattern)
    .eq('facility_status', 'active')
    .order('facility_name', { ascending: true })
    .range(0, PAGE_SIZE - 1);

  if (error) throw dbError('getFacilitiesByCity', error);

  return (data as Facility[]) ?? [];
}

export async function getFacilityBySlug(slug: string): Promise<Facility | null> {
  const supabase = createServerClient();

  const { data: facility, error: facilityError } = await supabase
    .from('facilities')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  if (facilityError) throw dbError('getFacilityBySlug', facilityError);
  if (!facility) return null;

  return facility as Facility;
}

export async function searchFacilities(query: string): Promise<Facility[]> {
  if (!query || query.trim().length < 2) return [];

  const supabase = createServerClient();
  const q = `%${query.trim()}%`;

  const { data, error } = await supabase
    .from('facilities')
    .select('id, facility_name, city, state, total_violations, slug, ai_summary')
    .eq('facility_status', 'active')
    .or(`facility_name.ilike.${q},city.ilike.${q}`)
    .order('facility_name', { ascending: true })
    .limit(20);

  if (error) {
    console.error('searchFacilities error:', error.message);
    return [];
  }

  return (data as Facility[]) ?? [];
}

export async function getAllStates(): Promise<StateStats[]> {
  const supabase = createServerClient();
  const allData: { state: string }[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('facilities')
      .select('state')
      .eq('facility_status', 'active')
      .order('state', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw dbError('getAllStates', error);
    if (!data || data.length === 0) break;
    allData.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  const counts: Record<string, number> = {};
  for (const row of allData) {
    counts[row.state] = (counts[row.state] ?? 0) + 1;
  }

  return Object.entries(counts).map(([state, facility_count]) => ({
    state,
    facility_count,
  }));
}

export async function getAllFacilitySlugs(): Promise<string[]> {
  const supabase = createServerClient();
  const allSlugs: string[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('facilities')
      .select('slug')
      .order('slug', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw dbError('getAllFacilitySlugs', error);
    if (!data || data.length === 0) break;
    allSlugs.push(...data.map((r: { slug: string }) => r.slug));
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return allSlugs;
}

export async function getFeaturedFacilities(
  stateCode: string,
  city?: string
): Promise<Facility[]> {
  const supabase = createServerClient();
  const today = new Date().toISOString().split('T')[0];

  let query = supabase
    .from('facilities')
    .select('*')
    .eq('state', stateCode.toUpperCase())
    .eq('facility_status', 'active')
    .eq('is_sponsored', true)
    .eq('sponsor_tier', 'featured_verified')
    .or(`sponsor_expiry_date.is.null,sponsor_expiry_date.gte.${today}`)
    .order('facility_name', { ascending: true });

  if (city) {
    // Replace spaces with single-char wildcard so "Kailua Kona" matches "KAILUA-KONA"
    query = query.ilike('city', city.replace(/\s/g, '_'));
  }

  const { data, error } = await query;

  if (error) {
    console.error('getFeaturedFacilities error:', error.message);
    return [];
  }

  return (data as Facility[]) ?? [];
}

/**
 * Resolve a city URL slug to the exact DB city name.
 * Handles the round-trip correctly even when DB city names contain
 * apostrophes, periods, or other characters that cityToSlug strips.
 *
 * Example: slug "lees-summit" → DB city "LEE'S SUMMIT"
 */
export async function resolveCity(
  stateCode: string,
  slug: string
): Promise<string | null> {
  const supabase = createServerClient();
  const allData: { city: string }[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('facilities')
      .select('city')
      .eq('state', stateCode.toUpperCase())
      .eq('facility_status', 'active')
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw dbError('resolveCity', error);
    if (!data || data.length === 0) break;
    allData.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  const seen = new Set<string>();
  for (const row of allData) {
    const c = row.city?.trim();
    if (c && !seen.has(c)) {
      seen.add(c);
      if (cityToSlug(c) === slug) return c;
    }
  }

  return null;
}

export async function getAllCitiesByState(stateCode: string): Promise<CityStats[]> {
  const supabase = createServerClient();
  const allData: { city: string }[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('facilities')
      .select('city')
      .eq('state', stateCode.toUpperCase())
      .eq('facility_status', 'active')
      .order('city', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw dbError('getAllCitiesByState', error);
    if (!data || data.length === 0) break;
    allData.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  const counts: Record<string, number> = {};
  for (const row of allData) {
    const city = row.city?.trim();
    if (city) counts[city] = (counts[city] ?? 0) + 1;
  }

  return Object.entries(counts)
    .map(([city, facility_count]) => ({ city, facility_count }))
    .sort((a, b) => a.city.localeCompare(b.city));
}

export interface TopFacility {
  facility_name: string;
  slug: string;
  city: string;
  total_violations: number | null;
}

export async function getTopFacilitiesByState(
  stateCode: string,
  limit = 5
): Promise<TopFacility[]> {
  const supabase = createServerClient();

  const { data, error } = await supabase
    .from('facilities')
    .select('facility_name, slug, city, total_violations')
    .eq('state', stateCode.toUpperCase())
    .eq('facility_status', 'active')
    .not('total_violations', 'is', null)
    .order('total_violations', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('getTopFacilitiesByState error:', error.message);
    return [];
  }

  return (data as TopFacility[]) ?? [];
}

export interface ViolationTypeStat {
  violation_code: string;
  count: number;
}

export async function getTopViolationTypesByState(
  stateCode: string,
  limit = 5
): Promise<ViolationTypeStat[]> {
  const supabase = createServerClient();

  // Pull a sample of violations for this state via an inner join on facilities.
  // 2 000-row cap keeps build-time cost bounded; enough to identify the top codes.
  const { data, error } = await supabase
    .from('violations')
    .select('violation_code, facilities!inner(state, facility_status)')
    .eq('facilities.state', stateCode.toUpperCase())
    .eq('facilities.facility_status', 'active')
    .limit(2000);

  if (error || !data || data.length === 0) return [];

  const counts: Record<string, number> = {};
  for (const row of data as Array<{ violation_code: string }>) {
    const code = row.violation_code?.trim();
    if (code) counts[code] = (counts[code] ?? 0) + 1;
  }

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([violation_code, count]) => ({ violation_code, count }));
}

export interface RelatedFacility {
  facility_name: string;
  slug: string;
  total_violations: number | null;
}

export async function getRelatedFacilities(
  stateCode: string,
  city: string,
  currentSlug: string
): Promise<RelatedFacility[]> {
  const supabase = createServerClient();

  const { data, error } = await supabase
    .from('facilities')
    .select('facility_name, slug, total_violations')
    .eq('state', stateCode.toUpperCase())
    .ilike('city', city.replace(/\s/g, '_'))
    .eq('facility_status', 'active')
    .neq('slug', currentSlug)
    .order('total_violations', { ascending: false, nullsFirst: false })
    .limit(5);

  if (error) {
    console.error('getRelatedFacilities error:', error.message);
    return [];
  }

  return (data as RelatedFacility[]) ?? [];
}
