// GET /api/catalog → ProductLite[]  (display index so the UI can resolve the
// product_ids in draft lines / swaps / have_already to names + prices)
import { getRepositories } from '@/infra/repositories';
import { jsonOk, toErrorResponse } from '@/infra/http';

export async function GET(): Promise<Response> {
  try {
    const repos = await getRepositories();
    const products = await repos.catalog.listAll();
    const lite = products.map((p) => ({
      product_id: p.product_id,
      name: p.name,
      brand: p.brand,
      category: p.category,
      price_inr: p.price_inr,
      unit_size: p.unit_size,
      perishable: p.perishable,
      expiry_date: p.expiry_date ?? null,
      rating: p.rating,
    }));
    return jsonOk(lite);
  } catch (err) {
    return toErrorResponse(err);
  }
}
