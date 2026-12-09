import type { SupabaseClient } from '@supabase/supabase-js'

// Kinukuha ang kasalukuyang presyo ng bawat product (galing sa view na pricehist_current).
// Ang key ay ang prodcode (= SKU ng product sa Inventory).
export async function fetchCurrentPrices(
  supabase: SupabaseClient
): Promise<Record<string, number>> {
  const prices: Record<string, number> = {}

  const { data, error } = await supabase
    .from('pricehist_current')
    .select('prodcode, unitprice')

  if (error) {
    console.error('Error fetching current prices:', error.message)
    return prices
  }

  for (const row of data ?? []) {
    prices[row.prodcode] = Number(row.unitprice)
  }
  return prices
}